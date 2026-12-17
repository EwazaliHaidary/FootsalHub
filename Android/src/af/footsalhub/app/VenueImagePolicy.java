package af.footsalhub.app;

import java.util.Locale;

final class VenueImagePolicy {
    private VenueImagePolicy() {}

    private static final String[] MIME_TYPES = {"image/jpeg","image/png","image/webp"};

    static String[] allowedTypes() { return MIME_TYPES.clone(); }

    static boolean managerVenueRoute(String fragment) {
        if (fragment == null) return false;
        int query = fragment.indexOf('?');
        return "/manager/venue".equals(query < 0 ? fragment : fragment.substring(0, query));
    }

    static boolean isVenueImageMime(String input) {
        if (input == null) return false;
        String mime = input.trim().toLowerCase(Locale.ROOT);
        for (String allowed : MIME_TYPES) if (allowed.equals(mime)) return true;
        return false;
    }

    static boolean asksForVenueImages(String[] accept) {
        if (accept == null || accept.length == 0) return false;
        for (String group : accept) {
            if (group == null) return false;
            for (String type : group.split(",", -1)) if (!isVenueImageMime(type)) return false;
        }
        return true;
    }
}
