package af.footsalhub.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class WebViewCompatibility {
    // Keep this floor in sync with Front-end/vite.config.js for the Android bundle.
    static final int MIN_CHROMIUM = 80;
    private static final Pattern VERSION = Pattern.compile("^([0-9]{1,4})(?:\\.[0-9]+)*(?:[- ].*)?$");

    private WebViewCompatibility() {}

    static boolean needsUpdate(String versionName) {
        if (versionName == null || versionName.length() > 120) return false;
        Matcher version = VERSION.matcher(versionName.trim());
        if (!version.matches()) return false;
        int major = Integer.parseInt(version.group(1));
        // A missing or unrecognized vendor version must not lock users out.
        return major > 0 && major < MIN_CHROMIUM;
    }
}
