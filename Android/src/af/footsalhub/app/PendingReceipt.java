package af.footsalhub.app;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.Arrays;
import java.util.UUID;

/** A receipt waiting for Android's document picker; never leaves app-private cache. */
final class PendingReceipt {
    private static final byte[] SIGNATURE = {(byte) 137, 80, 78, 71, 13, 10, 26, 10};
    private static final long MAX_BYTES = 9_000_000;
    private static final long MAX_AGE_MS = 24 * 60 * 60 * 1000L;
    private final File directory;

    PendingReceipt(File directory) { this.directory = directory; }

    String stage(byte[] png) throws IOException {
        if (png.length <= SIGNATURE.length || png.length > MAX_BYTES
            || !Arrays.equals(SIGNATURE, Arrays.copyOf(png, SIGNATURE.length))) {
            throw new IOException("Invalid receipt image");
        }
        pruneExpired(System.currentTimeMillis());
        String token = "fh-pending-" + UUID.randomUUID().toString().replace("-", "") + ".png";
        Path file = Files.createFile(path(token));
        try {
            Files.write(file, png);
            return token;
        } catch (IOException | RuntimeException ex) {
            discard(token);
            throw ex;
        }
    }

    InputStream open(String token) throws IOException {
        Path file = path(token);
        if (file == null) throw new IOException("No pending receipt");
        BasicFileAttributes attrs = Files.readAttributes(file, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
        if (!attrs.isRegularFile() || attrs.size() <= SIGNATURE.length || attrs.size() > MAX_BYTES
            || expired(attrs, System.currentTimeMillis())) throw new IOException("Invalid pending receipt");
        return Files.newInputStream(file, LinkOption.NOFOLLOW_LINKS);
    }

    void discard(String token) {
        Path file = path(token);
        if (file == null) return;
        try {
            if (Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) Files.deleteIfExists(file);
        } catch (IOException ignored) { /* Bounded to app cache; eligible for later cleanup. */ }
    }

    void pruneExpired(long now) {
        File[] files = directory.listFiles();
        if (files == null) return;
        for (File entry : files) {
            Path file = path(entry.getName());
            if (file == null) continue;
            try {
                BasicFileAttributes attrs = Files.readAttributes(file, BasicFileAttributes.class, LinkOption.NOFOLLOW_LINKS);
                if (attrs.isRegularFile() && expired(attrs, now)) Files.deleteIfExists(file);
            } catch (IOException ignored) { /* An independent picker may have finished. */ }
        }
    }

    private static boolean expired(BasicFileAttributes attrs, long now) {
        return attrs.lastModifiedTime().toMillis() < now - MAX_AGE_MS;
    }

    private Path path(String token) {
        if (token == null || !token.matches("fh-pending-[0-9a-f]{32}\\.png")) return null;
        return new File(directory, token).toPath();
    }
}
