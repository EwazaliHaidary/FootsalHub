package af.footsalhub.app;

public final class VenueImagePolicyTest {
    static int assertions;
    static void check(boolean ok) {
        if (!ok) throw new AssertionError("venue photo check " + (assertions + 1));
        assertions++;
    }
    public static void main(String[] args) {
        check(VenueImagePolicy.managerVenueRoute("/manager/venue"));
        check(VenueImagePolicy.managerVenueRoute("/manager/venue?hall=2"));
        check(!VenueImagePolicy.managerVenueRoute("/manager/venue/anything"));
        check(!VenueImagePolicy.managerVenueRoute("/manager/venues"));
        check(!VenueImagePolicy.managerVenueRoute("/manager"));
        check(!VenueImagePolicy.managerVenueRoute("/venues/venue"));
        check(!VenueImagePolicy.managerVenueRoute(null));
        check(VenueImagePolicy.asksForVenueImages(new String[]{"image/jpeg,image/png,image/webp"}));
        check(VenueImagePolicy.asksForVenueImages(new String[]{" image/jpeg ", "IMAGE/PNG"}));
        check(!VenueImagePolicy.asksForVenueImages(new String[]{"image/*"}));
        check(!VenueImagePolicy.asksForVenueImages(new String[]{"image/png,application/pdf"}));
        check(!VenueImagePolicy.asksForVenueImages(new String[]{"image/png,"}));
        check(!VenueImagePolicy.asksForVenueImages(new String[]{"", "image/png"}));
        check(!VenueImagePolicy.asksForVenueImages(new String[]{null}));
        check(!VenueImagePolicy.asksForVenueImages(new String[]{}));
        check(!VenueImagePolicy.asksForVenueImages(null));
        check(!VenueImagePolicy.isVenueImageMime("image/svg+xml"));
        check(!VenueImagePolicy.isVenueImageMime("application/octet-stream"));
        check(VenueImagePolicy.isVenueImageMime("image/webp"));
        String[] types=VenueImagePolicy.allowedTypes();
        types[0]="*/*";
        check("image/jpeg".equals(VenueImagePolicy.allowedTypes()[0]));
        System.out.println("Android venue photo picker: " + assertions + " checks passed.");
    }
}
