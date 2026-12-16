package af.footsalhub.app;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** In-app storage for synthetic data only, behind the bundled offline client. */
final class DemoState extends SQLiteOpenHelper {
    private static final int MAX_BYTES = 256 * 1024;
    DemoState(Context context) { super(context, "footsalhub-offline-demo.db", null, 1); }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE demo_state (id INTEGER PRIMARY KEY CHECK(id=1), "
            + "revision INTEGER NOT NULL CHECK(revision>=0), payload TEXT NOT NULL)");
        db.execSQL("INSERT INTO demo_state VALUES (1,0,'null')");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        throw new IllegalStateException("No demo migration registered");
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
