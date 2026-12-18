package af.footsalhub.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.Manifest;
import android.content.ContentValues;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.media.MediaScannerConnection;
import android.provider.MediaStore;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsetsController;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebViewClient;
import android.widget.Toast;
import android.widget.EditText;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String ROOT = "/__fh_app/";
    private static final String SAVE = "fh-save-png:";
    private static final String CHANGE_SERVER = "fh-change-server";
    private static final int WRITE_RECEIPT = 4;
    private static final int PICK_VENUE_IMAGE = 6;
    private static final String PENDING_RECEIPT = "pendingReceiptToken";
    private static final String PENDING_NAME = "pendingReceiptName";
    private static final String DEMO_READ = "fh-demo-sqlite-read-v1";
    private static final String DEMO_WRITE = "fh-demo-sqlite-write-v1";
    private DemoState demoState;
    private WebView web;
    private ValueCallback<Uri[]> pendingVenueImage;
    private FrameLayout canvas;
    private PendingReceipt receipts;
    private String receiptToken;
    private String receiptName;
    private boolean receiptWriting;
    private volatile String serverOrigin;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (AppConfig.DEMO) demoState = new DemoState(this);
        receipts = new PendingReceipt(getCacheDir());
        if (state != null) {
            receiptToken = state.getString(PENDING_RECEIPT);
            receiptName = state.getString(PENDING_NAME);
        }
        receipts.pruneExpired(System.currentTimeMillis());
        canvas = new FrameLayout(this);
        setContentView(canvas);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            canvas.setOnApplyWindowInsetsListener((view, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        applyTheme(getPreferences(MODE_PRIVATE).getBoolean("dark", night));
        if (showWebViewUpdateIfNeeded()) return;
        String candidate = AppConfig.ORIGIN.isEmpty() ? getPreferences(MODE_PRIVATE).getString("server", "") : AppConfig.ORIGIN;
        serverOrigin = ServerOrigin.parse(candidate);
        if (serverOrigin == null) requestServer(false);
        else openClient(state);
    }

    private boolean showWebViewUpdateIfNeeded() {
        android.content.pm.PackageInfo provider;
        try { provider = WebView.getCurrentWebViewPackage(); }
        catch (RuntimeException unavailable) { return false; }
        if (provider == null || !WebViewCompatibility.needsUpdate(provider.versionName)) return false;

        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("WebView نیاز به به‌روزرسانی دارد")
            .setMessage("نسخهٔ فعلی Android System WebView برای نمایش فوتسال هاب قدیمی است. "
                + "از فروشگاه رسمی دستگاه، Android System WebView یا Chrome را به‌روز کنید و دوباره برنامه را باز کنید. "
                + "نیازی به حذف برنامه یا پاک‌کردن معلومات نیست.")
            .setCancelable(false)
            .setPositiveButton("بستن برنامه", (ignored, which) -> finish())
            .create();
        dialog.show();
        dialog.getWindow().getDecorView().setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        return true;
    }

    private boolean configurable() { return AppConfig.ORIGIN.isEmpty() && !AppConfig.DEMO; }

    private void requestServer(boolean editing) {
        EditText field = new EditText(this);
        field.setSingleLine(true);
        field.setTextDirection(View.TEXT_DIRECTION_LTR);
        field.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        field.setHint("https://");
        if (editing) { field.setText(serverOrigin); field.setSelection(field.length()); }
        FrameLayout box = new FrameLayout(this);
        int padding = (int) (22 * getResources().getDisplayMetrics().density);
        box.setPadding(padding, 0, padding, 0);
        box.addView(field);
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("اتصال به سرور فوتسال هاب")
            .setMessage(editing
                ? "فقط نشانی HTTPS سرور مورد اعتماد را وارد کن. تغییر نشانی از حساب اپ خارج می‌کند؛ رزروها روی سرور قبلی می‌مانند."
                : "آدرس HTTPS سرور خودت را وارد کن. مثال: https://example.com")
            .setView(box).setCancelable(editing)
            .setNegativeButton(editing ? "انصراف" : "بستن اپ", (ignored, which) -> { if (!editing) finish(); })
            .setPositiveButton(editing ? "ذخیرهٔ نشانی" : "اتصال", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(button -> {
            String origin = ServerOrigin.parse(field.getText().toString());
            if (origin == null) { field.setError("فقط آدرس HTTPS، بدون مسیر یا نام کاربری."); return; }
            dialog.dismiss();
            if (origin.equals(serverOrigin)) return;
            if (editing) {
                discardWebView();
                CookieManager.getInstance().removeAllCookies(removed -> {
                    // Cookies may be shared across ports or parent domains. Never carry a session
                    // to a newly chosen server; this only affects this app's WebView cookie store.
                    if (!isFinishing() && !isDestroyed()) useOrigin(origin);
                });
            } else useOrigin(origin);
        }));
        dialog.show();
    }

    private void useOrigin(String origin) {
        serverOrigin = origin;
        getPreferences(MODE_PRIVATE).edit().putString("server", origin).apply();
        openClient(null);
    }

    private void discardWebView() {
        completeVenueImage(null);
        if (web == null) return;
        WebView previous = web;
        web = null;
        previous.stopLoading();
        canvas.removeView(previous);
        previous.destroy();
    }

    @Override protected void onDestroy() {
        discardWebView();
        if (demoState != null) demoState.close();
        super.onDestroy();
    }

    private void applyTheme(boolean dark) {
        int color = Color.parseColor(dark ? "#101D19" : "#F4F7F2");
        canvas.setBackgroundColor(color);
        if (web != null) web.setBackgroundColor(color);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(dark ? 0 : mask, mask);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(dark ? 0 :
                View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
    }

    private void openClient(Bundle state) {
        web = new WebView(this);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        if (AppConfig.DEMO) web.getSettings().setBlockNetworkLoads(true);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (request.isForMainFrame() && withinBundle(url)) return false;
                if (!AppConfig.DEMO && request.isForMainFrame() && request.hasGesture() && "tel".equals(url.getScheme())
                    && url.toString().matches("tel:[+0-9(). -]{5,30}")) {
                    try { startActivity(new Intent(Intent.ACTION_DIAL, url)); }
                    catch (android.content.ActivityNotFoundException ignored) { }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (withinBundle(request.getUrl())) return bundled(request.getUrl().getPath());
                if (request.isForMainFrame() || AppConfig.DEMO) return notFound();
                return null;
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                return recoverRenderer(view);
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (view == web && withinBundle(Uri.parse(url))) view.evaluateJavascript(
                    "window.__footAndroid = true; window.__footCanChangeServer = " + configurable()
                    + "; window.dispatchEvent(new Event('fh-android-ready'));", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                    FileChooserParams request) {
                if (!venueImagePage(view) || pendingVenueImage != null
                        || request.getMode() != FileChooserParams.MODE_OPEN || request.isCaptureEnabled()
                        || !VenueImagePolicy.asksForVenueImages(request.getAcceptTypes())) {
                    callback.onReceiveValue(null);
                    return true;
                }
                pendingVenueImage = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, VenueImagePolicy.allowedTypes())
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(pick, PICK_VENUE_IMAGE); }
                catch (RuntimeException unavailable) {
                    completeVenueImage(null);
                    Toast.makeText(MainActivity.this, "انتخاب‌گر عکس در دسترس نیست.", Toast.LENGTH_SHORT).show();
                }
                return true;
            }
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                if (!withinBundle(Uri.parse(url))) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("بلی", (dialog, which) -> result.confirm())
                    .setNegativeButton("نخیر", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsPrompt(WebView view, String url, String message, String data, JsPromptResult result) {
                if (!withinBundle(Uri.parse(url))) { result.cancel(); return true; }
                if ("fh-demo-ledger-read-v1".equals(message)) {
                    if (demoState == null || view != web
                            || !url.equals(serverOrigin + ROOT + "index.html") && !url.startsWith(serverOrigin + ROOT + "index.html#")) {
                        result.cancel();
                        return true;
                    }
                    try { result.confirm(demoState.finance()); }
                    catch (org.json.JSONException | RuntimeException invalid) { result.cancel(); }
                    return true;
                }
                if (DEMO_READ.equals(message) || DEMO_WRITE.equals(message)) {
                    if (demoState == null || view != web
                            || !url.equals(serverOrigin + ROOT + "index.html") && !url.startsWith(serverOrigin + ROOT + "index.html#")) {
                        result.cancel();
                        return true;
                    }
                    try {
                        String response = DEMO_READ.equals(message) ? demoState.read() : demoState.write(data);
                        if (response == null) result.cancel();
                        else result.confirm(response);
                    } catch (org.json.JSONException | RuntimeException ex) {
                        result.cancel();
                    }
                    return true;
                }
                if (CHANGE_SERVER.equals(message)) {
                    if (!configurable() || receiptToken != null || receiptWriting || view != web) {
                        result.cancel();
                    } else {
                        result.confirm("ok");
                        view.post(() -> { if (!isFinishing() && !isDestroyed() && view == web) requestServer(true); });
                    }
                    return true;
                }
                if ("fh-theme:dark".equals(message) || "fh-theme:light".equals(message)) {
                    boolean dark = "fh-theme:dark".equals(message);
                    applyTheme(dark);
                    getPreferences(MODE_PRIVATE).edit().putBoolean("dark", dark).apply();
                    result.confirm("ok");
                    return true;
                }
                if (!message.startsWith(SAVE) || view != web || receiptToken != null || receiptWriting
                    || data == null || data.length() > 12_000_000) { result.cancel(); return true; }
                String name = message.substring(SAVE.length());
                if (!name.matches("footsalhub-booking-[a-zA-Z0-9-]{1,80}\\.png")) { result.cancel(); return true; }
                try {
                    byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
                    receiptToken = receipts.stage(bytes);
                    receiptName = name;
                    if (!canSaveReceipt()) {
                        requestPermissions(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE,
                            Manifest.permission.WRITE_EXTERNAL_STORAGE}, WRITE_RECEIPT);
                    } else saveReceipt();
                    result.confirm("ok");
                } catch (IOException | RuntimeException ex) {
                    receipts.discard(receiptToken);
                    receiptToken = receiptName = null;
                    result.cancel();
                }
                return true;
            }
        });
        canvas.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.requestFocus(View.FOCUS_DOWN);
        if (AppConfig.DEMO || state == null || web.restoreState(state) == null) web.loadUrl(serverOrigin + ROOT + "index.html");
    }

    private boolean recoverRenderer(WebView crashed) {
        // A previously removed WebView must never disturb the current one.
        if (crashed == null || crashed != web) return true;
        web = null;
        // The old file input belongs to the dead renderer. Never hand it a new URI.
        pendingVenueImage = null;
        canvas.removeView(crashed);
        crashed.destroy();

        if (!isFinishing() && !isDestroyed()) {
            new AlertDialog.Builder(this)
                .setTitle("نمایش برنامه متوقف شد")
                .setMessage("می‌توانید فوتسال هاب را دوباره باز کنید. اگر هنگام رزرو یا ثبت دریافت بودید، پیش از ثبت دوباره فهرست همان بخش را بررسی کنید.")
                .setCancelable(false)
                .setPositiveButton("باز کردن دوباره", (dialog, which) -> {
                    if (web == null && !isFinishing() && !isDestroyed()) {
                        if (!showWebViewUpdateIfNeeded()) openClient(null);
                    }
                })
                .setNegativeButton("بستن برنامه", (dialog, which) -> finish())
                .show();
        }
        return true;
    }

    private boolean venueImagePage(WebView view) {
        if (AppConfig.DEMO || view == null || view != web || view.getUrl() == null) return false;
        Uri here = Uri.parse(view.getUrl());
        return sameOrigin(here) && (ROOT + "index.html").equals(here.getEncodedPath())
            && VenueImagePolicy.managerVenueRoute(here.getFragment());
    }

    private void completeVenueImage(Uri uri) {
        ValueCallback<Uri[]> callback = pendingVenueImage;
        pendingVenueImage = null;
        if (callback != null) callback.onReceiveValue(uri == null ? null : new Uri[]{uri});
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_VENUE_IMAGE || pendingVenueImage == null) return;
        if (result != RESULT_OK || data == null || !venueImagePage(web)) {
            completeVenueImage(null);
            return;
        }
        Uri selected = data.getData();
        android.content.ClipData clip = data.getClipData();
        if (clip != null) {
            Uri only = clip.getItemCount() == 1 ? clip.getItemAt(0).getUri() : null;
            if (only == null || (selected != null && !selected.equals(only))) selected = null;
            else selected = only;
        }
        try {
            if (selected == null || !"content".equals(selected.getScheme())
                    || !DocumentsContract.isDocumentUri(this, selected)
                    || checkUriPermission(selected, android.os.Process.myPid(), android.os.Process.myUid(),
                        Intent.FLAG_GRANT_READ_URI_PERMISSION) != PackageManager.PERMISSION_GRANTED
                    || !VenueImagePolicy.isVenueImageMime(getContentResolver().getType(selected))) {
                Toast.makeText(this, "فقط یک عکس JPG، PNG یا WebP از Files انتخاب کنید.", Toast.LENGTH_LONG).show();
                selected = null;
            }
        } catch (RuntimeException invalid) { selected = null; }
        completeVenueImage(selected);
    }

    private boolean sameOrigin(Uri url) {
        Uri origin = Uri.parse(serverOrigin);
        return "https".equals(url.getScheme()) && origin.getEncodedAuthority().equals(url.getEncodedAuthority());
    }

    private boolean withinBundle(Uri url) { return sameOrigin(url) && url.getPath() != null && url.getPath().startsWith(ROOT); }

    private WebResourceResponse bundled(String path) {
        String name = path.substring(ROOT.length());
        if (!name.matches("[A-Za-z0-9_/.-]+") || name.contains("..")) return notFound();
        String mime = name.endsWith(".js") ? "text/javascript" : name.endsWith(".css") ? "text/css"
            : name.endsWith(".webp") ? "image/webp" : name.endsWith(".svg") ? "image/svg+xml"
            : name.equals("index.html") ? "text/html" : "application/octet-stream";
        Map<String,String> headers = new HashMap<>();
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Referrer-Policy", "same-origin");
        if (AppConfig.DEMO) headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
        else headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data: blob:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
        try {
            return new WebResourceResponse(mime, mime.startsWith("image/") ? null : "UTF-8", 200, "OK", headers, getAssets().open(name));
        } catch (IOException e) { return notFound(); }
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }

    // Android 8/9 can require both permission app-ops for the shared write mount.
    // No storage permission is requested by the MediaStore path on Android 10+.
    private boolean canSaveReceipt() {
        return Build.VERSION.SDK_INT >= 29 ||
            (checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED);
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] grants) {
        super.onRequestPermissionsResult(request, permissions, grants);
        if (request != WRITE_RECEIPT || receiptToken == null) return;
        if (grants.length > 0 && canSaveReceipt()) {
            saveReceipt();
        } else {
            receipts.discard(receiptToken);
            receiptToken = receiptName = null;
            Toast.makeText(this, "برای ذخیره در پوشهٔ فوتسال هاب، اجازهٔ ذخیره‌سازی لازم است.", Toast.LENGTH_LONG).show();
        }
    }

    private void saveReceipt() {
        String token = receiptToken;
        String name = receiptName;
        receiptToken = receiptName = null;
        receiptWriting = true;
        new Thread(() -> {
            boolean saved = false;
            try (InputStream png = receipts.open(token)) {
                if (name == null || !name.matches("footsalhub-booking-[a-zA-Z0-9-]{1,80}\\.png")) throw new IOException("Invalid receipt name");
                if (Build.VERSION.SDK_INT >= 29) saveModernReceipt(getContentResolver(), png, name);
                else saveLegacyReceipt(png, name);
                saved = true;
            } catch (IOException | RuntimeException failure) {
                // Report an unsuccessful write; no browser download fallback or file chooser.
            } finally {
                receipts.discard(token);
                final boolean ok = saved;
                runOnUiThread(() -> {
                    receiptWriting = false;
                    Toast.makeText(getApplicationContext(), ok
                        ? "عکس رزرو در Pictures/FootsalHub ذخیره شد."
                        : "عکس ذخیره نشد. دوباره کوشش کنید.",
                        ok ? Toast.LENGTH_SHORT : Toast.LENGTH_LONG).show();
                });
            }
        }, "footsal-receipt").start();
    }

    private static void saveModernReceipt(ContentResolver resolver, InputStream png, String name) throws IOException {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/FootsalHub");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        // The combined external media volume is for reads; target the primary Pictures folder.
        Uri collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        Uri uri = resolver.insert(collection, values);
        if (uri == null) throw new IOException("Cannot create receipt");
        boolean committed = false;
        try {
            try (OutputStream out = resolver.openOutputStream(uri, "w")) { copyReceipt(png, out); }
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            if (resolver.update(uri, values, null, null) != 1) throw new IOException("Cannot publish receipt");
            committed = true;
        } finally {
            if (!committed) try { resolver.delete(uri, null, null); } catch (RuntimeException ignored) {}
        }
    }

    private void saveLegacyReceipt(InputStream png, String name) throws IOException {
        File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "FootsalHub");
        if (!dir.mkdirs() && !dir.isDirectory()) throw new IOException("Cannot create receipt folder");
        String stem = name.substring(0, name.length() - 4);
        for (int count = 0; count < 100; count++) {
            File file = new File(dir, count == 0 ? name : stem + "-" + count + ".png");
            if (!file.createNewFile()) continue;
            boolean committed = false;
            try {
                try (OutputStream out = new FileOutputStream(file)) { copyReceipt(png, out); }
                committed = true;
            } finally {
                if (!committed) file.delete();
            }
            MediaScannerConnection.scanFile(this, new String[]{file.getAbsolutePath()}, new String[]{"image/png"}, null);
            return;
        }
        throw new IOException("No unused receipt filename");
    }

    private static void copyReceipt(InputStream png, OutputStream out) throws IOException {
        if (out == null) throw new IOException("Cannot write receipt");
        byte[] buffer = new byte[8192];
        for (int count; (count = png.read(buffer)) != -1;) out.write(buffer, 0, count);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (receiptToken != null) {
            state.putString(PENDING_RECEIPT, receiptToken);
            state.putString(PENDING_NAME, receiptName);
        }
        if (web != null) web.saveState(state);
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
