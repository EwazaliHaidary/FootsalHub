package af.footsalhub.app;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.Arrays;
import java.util.Base64;
import java.util.Comparator;
import java.util.stream.Stream;

public final class PendingReceiptTest {
    private static int checks;
    private static final byte[] PNG = Base64.getDecoder().decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XpqkAAAAASUVORK5CYII=");

    private static void expect(boolean result) {
        if (!result) throw new AssertionError("Receipt check " + (checks + 1));
        checks++;
    }

    private interface Checked { void run() throws IOException; }
    private static void rejects(Checked action) {
        try {
            action.run();
            throw new AssertionError("Expected failure");
        } catch (IOException expected) { checks++; }
    }

    public static void main(String[] ignored) throws IOException {
        Path root = Files.createTempDirectory("fh-receipts-");
        try {
            Path cache = Files.createDirectory(root.resolve("cache"));
            PendingReceipt first = new PendingReceipt(cache.toFile());
            String token = first.stage(PNG);
            expect(token.matches("fh-pending-[0-9a-f]{32}\\.png"));
            PendingReceipt afterRecreation = new PendingReceipt(cache.toFile());
            try (InputStream saved = afterRecreation.open(token)) {
                ByteArrayOutputStream restored = new ByteArrayOutputStream();
                byte[] buffer = new byte[512];
                int read;
                while ((read = saved.read(buffer)) != -1) restored.write(buffer, 0, read);
                expect(Arrays.equals(restored.toByteArray(), PNG));
            }
            String second = first.stage(PNG);
            expect(!token.equals(second));
            afterRecreation.discard(token);
            expect(!Files.exists(cache.resolve(token)) && Files.isRegularFile(cache.resolve(second)));
            rejects(() -> afterRecreation.open(token).close());
            rejects(() -> afterRecreation.stage(new byte[25]));
            rejects(() -> afterRecreation.stage(Arrays.copyOf(PNG, 9_000_001)));
            rejects(() -> afterRecreation.open("../trusted.png").close());
            Path target = Files.write(root.resolve("trusted.png"), PNG);
            Path link = Files.createSymbolicLink(cache.resolve("fh-pending-42424242424242424242424242424242.png"), target);
            rejects(() -> afterRecreation.open(link.getFileName().toString()).close());
            afterRecreation.discard(link.getFileName().toString());
            expect(Files.isSymbolicLink(link) && Files.exists(target));
            Path unrelated = Files.write(cache.resolve("unrelated.png"), PNG);
            long now = System.currentTimeMillis();
            FileTime old = FileTime.fromMillis(now - 25 * 60 * 60 * 1000L);
            Files.setLastModifiedTime(cache.resolve(second), old);
            Files.setLastModifiedTime(unrelated, old);
            rejects(() -> afterRecreation.open(second).close());
            String active = first.stage(PNG);
            expect(Files.isRegularFile(cache.resolve(active)) && !Files.exists(cache.resolve(second)));
            afterRecreation.pruneExpired(now);
            expect(Files.exists(unrelated) && Files.isSymbolicLink(link) && Files.exists(target));
            afterRecreation.discard(active);
            expect(!Files.exists(cache.resolve(active)));
            System.out.println("Pending Android receipt: " + checks + " checks passed.");
        } finally {
            try (Stream<Path> paths = Files.walk(root)) {
                for (Path path : (Iterable<Path>) paths.sorted(Comparator.reverseOrder())::iterator) Files.delete(path);
            }
        }
    }
}
