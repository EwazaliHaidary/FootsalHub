package af.footsalhub.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

public final class MainActivity extends Activity {
    private static final String ROOT = "/__fh_app/";
    private static final String SAVE = "fh-save-png:";
    private static final int SAVE_FILE = 4;
    private WebView web;
    private byte[] receipt;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#F4F7F2"));
        web.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return WindowInsets.CONSUMED;
        });
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        else getWindow().setStatusBarColor(Color.WHITE);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (request.isForMainFrame() && withinBundle(url)) return false;
                if (request.isForMainFrame() && request.hasGesture() && "tel".equals(url.getScheme())
                    && url.toString().matches("tel:[+0-9(). -]{5,30}")) {
                    try { startActivity(new Intent(Intent.ACTION_DIAL, url)); }
                    catch (android.content.ActivityNotFoundException ignored) { }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (withinBundle(request.getUrl())) return bundled(request.getUrl().getPath());
                if (request.isForMainFrame() || (AppConfig.DEMO && sameOrigin(request.getUrl()))) return notFound();
                return null;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (withinBundle(Uri.parse(url))) view.evaluateJavascript("window.__footAndroid = true", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                if (!withinBundle(Uri.parse(url))) { result.cancel(); return true; }
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("بلی", (dialog, which) -> result.confirm())
                    .setNegativeButton("نخیر", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsPrompt(WebView view, String url, String message, String data, JsPromptResult result) {
                if (!withinBundle(Uri.parse(url)) || !message.startsWith(SAVE) || receipt != null
                    || data == null || data.length() > 12_000_000) { result.cancel(); return true; }
                String name = message.substring(SAVE.length());
                if (!name.matches("footsalhub-booking-[a-zA-Z0-9-]{1,80}\\.png")) { result.cancel(); return true; }
                try {
                    byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
                    if (bytes.length < 8 || bytes[0] != (byte) 137 || bytes[1] != 80 || bytes[2] != 78 || bytes[3] != 71
                        || bytes[4] != 13 || bytes[5] != 10 || bytes[6] != 26 || bytes[7] != 10) { result.cancel(); return true; }
                    Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/png").putExtra(Intent.EXTRA_TITLE, name);
                    receipt = bytes;
                    startActivityForResult(save, SAVE_FILE);
                    result.confirm("ok");
                } catch (RuntimeException ex) { receipt = null; result.cancel(); }
                return true;
            }
        });
        setContentView(web, new ViewGroup.LayoutParams(-1, -1));
        if (state == null || web.restoreState(state) == null) web.loadUrl(AppConfig.ORIGIN + ROOT + "index.html");
    }

    private boolean sameOrigin(Uri url) {
        Uri origin = Uri.parse(AppConfig.ORIGIN);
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
        headers.put("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data: blob:; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
        try {
            return new WebResourceResponse(mime, mime.startsWith("image/") ? null : "UTF-8", 200, "OK", headers, getAssets().open(name));
        } catch (IOException e) { return notFound(); }
    }

    private WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != SAVE_FILE) return;
        byte[] png = receipt;
        receipt = null;
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
            if (png == null || out == null) throw new IOException();
            out.write(png);
            Toast.makeText(this, "عکس رزرو ذخیره شد.", Toast.LENGTH_SHORT).show();
        } catch (IOException | SecurityException ex) {
            Toast.makeText(this, "عکس ذخیره نشد. دوباره کوشش کنید.", Toast.LENGTH_LONG).show();
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        web.saveState(state);
        super.onSaveInstanceState(state);
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
