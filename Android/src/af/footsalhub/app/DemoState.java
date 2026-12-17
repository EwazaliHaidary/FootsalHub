package af.footsalhub.app;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.nio.charset.StandardCharsets;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** In-app storage for synthetic data only, behind the bundled offline client. */
final class DemoState extends SQLiteOpenHelper {
    private static final int MAX_BYTES = 256 * 1024;
    private final Context context;
    DemoState(Context context) {
        super(context, "footsalhub-offline-demo.db", null, 2);
        this.context = context;
    }

    @Override public void onConfigure(SQLiteDatabase db) {
        db.setForeignKeyConstraintsEnabled(true);
    }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE demo_state (id INTEGER PRIMARY KEY CHECK(id=1), "
            + "revision INTEGER NOT NULL CHECK(revision>=0), payload TEXT NOT NULL)");
        db.execSQL("INSERT INTO demo_state VALUES (1,0,'null')");
        seedLedger(db);
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion != 1 || newVersion != 2) throw new IllegalStateException("No demo migration registered");
        seedLedger(db);
    }

    private void seedLedger(SQLiteDatabase db) {
        try (BufferedReader sql = new BufferedReader(new InputStreamReader(
                context.getAssets().open("demo-ledger.sql"), StandardCharsets.UTF_8))) {
            for (String line; (line = sql.readLine()) != null;) {
                if (!line.trim().isEmpty()) db.execSQL(line);
            }
        } catch (IOException missing) {
            throw new IllegalStateException("Demo ledger asset unavailable", missing);
        }
    }

    String finance() throws JSONException {
        SQLiteDatabase db = getReadableDatabase();
        JSONArray venues = new JSONArray(), receipts = new JSONArray(), expenses = new JSONArray();
        try (Cursor rows = db.rawQuery("SELECT id,name FROM demo_ledger_venue ORDER BY id", null)) {
            while (rows.moveToNext()) venues.put(new JSONObject().put("id",rows.getInt(0)).put("name",rows.getString(1)));
        }
        try (Cursor rows = db.rawQuery("SELECT b.venue_id,b.reference,b.start_at,b.agreed_minor,p.paid_at,p.amount_minor "
                + "FROM demo_ledger_payment p JOIN demo_ledger_booking b ON p.booking_ref=b.reference ORDER BY p.paid_at",null)) {
            while (rows.moveToNext()) receipts.put(new JSONObject().put("venueId",rows.getInt(0))
                .put("reference",rows.getString(1)).put("startAt",rows.getString(2)).put("agreedMinor",rows.getInt(3))
                .put("receivedAt",rows.getString(4)).put("amountMinor",rows.getInt(5)));
        }
        try (Cursor rows = db.rawQuery("SELECT venue_id,expense_date,title,amount_minor FROM demo_ledger_expense ORDER BY expense_date,id",null)) {
            while (rows.moveToNext()) expenses.put(new JSONObject().put("venueId",rows.getInt(0))
                .put("date",rows.getString(1)).put("title",rows.getString(2)).put("amountMinor",rows.getInt(3)));
        }
        return new JSONObject().put("venues",venues).put("receipts",receipts).put("expenses",expenses).toString();
    }

    String read() throws JSONException {
        try (Cursor row = getReadableDatabase().query("demo_state",
                new String[]{"revision","payload"}, "id=1", null, null, null, null)) {
            if (!row.moveToFirst()) throw new IllegalStateException("Demo state unavailable");
            return new JSONObject().put("revision", row.getInt(0))
                .put("state", row.getString(1).equals("null") ? JSONObject.NULL : new JSONObject(row.getString(1)))
                .toString();
        }
    }

    String write(String input) throws JSONException {
        if (input == null || input.length() > MAX_BYTES
                || input.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) return null;
        JSONObject request = new JSONObject(input);
        int revision = request.getInt("revision");
        if (revision < 0 || revision == Integer.MAX_VALUE) return null;
        JSONObject state = request.getJSONObject("state");
        JSONObject account = state.getJSONObject("account");
        JSONArray bookings = state.getJSONArray("records");
        JSONArray salt = state.getJSONArray("salt");
        if (account.getInt("id") != 1 || bookings.length() > 500 || salt.length() != 16
                || !state.getString("digest").matches("[0-9,]{63,127}")) return null;
        ContentValues values = new ContentValues();
        values.put("revision", revision + 1);
        values.put("payload", state.toString());
        int changed = getWritableDatabase().update("demo_state", values,
            "id=1 AND revision=?", new String[]{Integer.toString(revision)});
        return changed == 1 ? Integer.toString(revision + 1) : null;
    }
}
