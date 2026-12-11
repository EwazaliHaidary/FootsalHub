package af.footsalhub.app;

import java.net.URI;
import java.util.Locale;

final class ServerOrigin {
    private ServerOrigin() {}

    static String parse(String input) {
        if (input == null || input.length() > 270) return null;
        try {
            URI url = new URI(input.trim());
            String path = url.getRawPath();
            String host = url.getHost();
            int port = url.getPort();
            if (!"https".equalsIgnoreCase(url.getScheme()) || host == null || host.isEmpty()
                    || url.getRawUserInfo() != null || url.getRawQuery() != null || url.getRawFragment() != null
                    || (!path.isEmpty() && !"/".equals(path)) || port == 0 || port > 65535
                    || !host.matches("[A-Za-z0-9][A-Za-z0-9.-]*")) return null;
            return "https://" + host.toLowerCase(Locale.ROOT) + (port == -1 || port == 443 ? "" : ":" + port);
        } catch (java.net.URISyntaxException | NullPointerException e) { return null; }
    }
}
