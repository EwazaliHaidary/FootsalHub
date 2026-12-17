package af.footsalhub.app;

public final class WebViewCompatibilityTest {
    private static void check(String value, boolean knownOld) {
        if (WebViewCompatibility.needsUpdate(value) != knownOld) {
            throw new AssertionError("Wrong result for: " + value);
        }
    }

    public static void main(String[] args) {
        check("66.0.3359.158", true);
        check("79.0.3945.136", true);
        check(" 79.0.3945.136 ", true);
        check("79.1.2.3-beta", true);
        check("79", true);
        check("80.0.3987.99", false);
        check("101.0.4951.61", false);
        check("131.0.1.0 beta", false);
        check(null, false);
        check("", false);
        check("0.0.0", false);
        check("custom", false);
        check("80.", false);
        check("99999999999999999.0.1", false);
        check("-1.0.7", false);
        System.out.println("Android WebView floor: 15 checks passed.");
    }
}
