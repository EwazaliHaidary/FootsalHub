package af.footsalhub.app;

import android.app.Activity;
import android.app.Instrumentation;
import android.os.Bundle;
import android.os.Process;
import org.json.JSONArray;
import org.json.JSONObject;

/** Runs against real Android SQLite in a fresh, disposable offline Demo installation. */
public final class DemoStateInstrumentation extends Instrumentation {
    private static final String DEMO_PACKAGE = "af.footsalhub.offlinedemo";
    private static final String REFERENCE = "QA-OFFLINE-ONLY";
    private String phase;

    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        phase = arguments.getString("phase", "");
        start();
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        int result = Activity.RESULT_CANCELED;
        try {
            check(DEMO_PACKAGE.equals(getTargetContext().getPackageName()), "Not the offline Demo package");
            try (DemoState state = new DemoState(getTargetContext())) {
                if ("write".equals(phase)) writeSynthetic(state);
                else if ("read".equals(phase)) verifyAfterRestart(state);
                else throw new AssertionError("Explicit write/read phase required");
                checkLedger(new JSONObject(state.finance()));
            }
            report.putString("stream", "FH_DEMO_STATE_PASS_" + phase + "\n");
            result = Activity.RESULT_OK;
        } catch (Exception | AssertionError e) {
            report.putString("stream", "FH_DEMO_STATE_FAIL: " + e + "\n");
        }
        finish(result, report);
    }

    private static void writeSynthetic(DemoState store) throws Exception {
        JSONObject blank = new JSONObject(store.read());
        check(blank.getInt("revision") == 0 && blank.isNull("state"), "Test requires a clean Demo data directory");
        JSONArray salt = new JSONArray();
        for (int i = 0; i < 16; i++) salt.put(i);
        JSONObject fixture = new JSONObject()
            .put("account", new JSONObject().put("id", 1).put("first_name", "نمونه"))
            .put("salt", salt).put("digest", new String(new char[64]).replace('\0', '1'))
            .put("qa_pid", Process.myPid())
            .put("records", new JSONArray().put(new JSONObject().put("reference", REFERENCE).put("agreed_price", "800.00")));
        String request = new JSONObject().put("revision", 0).put("state", fixture).toString();
        check("1".equals(store.write(request)), "Initial write failed");
        check(store.write(request) == null, "Repeated revision overwrote the stored state");
    }

    private static void verifyAfterRestart(DemoState store) throws Exception {
        JSONObject row = new JSONObject(store.read()), state = row.getJSONObject("state");
        check(row.getInt("revision") == 1, "Unexpected stored revision after restart");
        check(state.getInt("qa_pid") != Process.myPid(), "Test must use a new process");
        check("نمونه".equals(state.getJSONObject("account").getString("first_name")), "Account changed after restart");
        JSONObject booking = state.getJSONArray("records").getJSONObject(0);
        check(REFERENCE.equals(booking.getString("reference")) && "800.00".equals(booking.getString("agreed_price")), "Booking or saved fee changed after restart");
    }

    private static void checkLedger(JSONObject ledger) throws Exception {
        JSONArray receipts = ledger.getJSONArray("receipts"), expenses = ledger.getJSONArray("expenses");
        check(ledger.getJSONArray("venues").length() == 2, "Missing sample venues");
        check(receipts.length() == 3 && expenses.length() == 2, "Missing sample ledger");
        JSONObject first = receipts.getJSONObject(0), second = receipts.getJSONObject(1), third = receipts.getJSONObject(2);
        check(first.getInt("venueId") == 1 && second.getInt("venueId") == 1 && third.getInt("venueId") == 2,
            "Sample venue isolation changed");
        check(first.getInt("amountMinor") == 50_000 && second.getInt("amountMinor") == 80_000
            && "2026-03-20T19:29:00Z".equals(first.getString("receivedAt"))
            && "2026-03-20T19:31:00Z".equals(second.getString("receivedAt")), "Sample payments at Kabul midnight changed");
        check(expenses.getJSONObject(0).getInt("amountMinor") == 90_000, "Sample expense changed");
    }

    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }
}
