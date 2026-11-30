package ly.read.app;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Rect;
import android.graphics.pdf.PdfRenderer;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Read.ly v1.2 — a thin WebView shell: serves the reader UI and imported books, handles import and orientation. */
public class MainActivity extends Activity {
    private static final String HOST = "app.readly";
    private static final int PICK = 41;

    private WebView web;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final JSONArray pending = new JSONArray();
    private boolean pageReady = false;
    private boolean immersive = false;

    // on-device OCR (ML Kit) for PDFs with a broken or missing text layer
    private final ExecutorService ocrExec = Executors.newSingleThreadExecutor();
    private volatile String ocrJob = null;
    private volatile boolean ocrPaused = false;
    private volatile boolean actPaused = false;
    private TextRecognizer devaRec, latinRec;

    private synchronized TextRecognizer recognizer(String lang) {
        if ("eng".equals(lang)) {
            if (latinRec == null) latinRec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            return latinRec;
        }
        if (devaRec == null) devaRec = TextRecognition.getClient(new DevanagariTextRecognizerOptions.Builder().build());
        return devaRec;
    }

    private String recognize(Bitmap bmp, String lang) throws Exception {
        Text t = Tasks.await(recognizer(lang).process(InputImage.fromBitmap(bmp, 0)));
        JSONObject o = new JSONObject();
        o.put("w", bmp.getWidth());
        o.put("h", bmp.getHeight());
        JSONArray ls = new JSONArray();
        for (Text.TextBlock b : t.getTextBlocks()) {
            for (Text.Line l : b.getLines()) {
                Rect r = l.getBoundingBox();
                if (r == null) continue;
                JSONObject x = new JSONObject();
                x.put("t", l.getText());
                x.put("l", r.left);
                x.put("top", r.top);
                x.put("r", r.right);
                x.put("b", r.bottom);
                ls.put(x);
            }
        }
        o.put("lines", ls);
        return o.toString();
    }

    private static Bitmap renderPage(PdfRenderer pr, int i) {
        PdfRenderer.Page pg = pr.openPage(i);
        int w = 1400;
        int h = (int) ((long) w * pg.getHeight() / Math.max(1, pg.getWidth()));
        h = Math.max(200, Math.min(h, 4200));
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        bmp.eraseColor(Color.WHITE);
        pg.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
        pg.close();
        return bmp;
    }

    private static double devaRatio(String json) {
        int deva = 0, letters = 0;
        try {
            JSONArray ls = new JSONObject(json).getJSONArray("lines");
            for (int i = 0; i < ls.length(); i++) {
                String t = ls.getJSONObject(i).getString("t");
                for (int k = 0; k < t.length(); k++) {
                    char c = t.charAt(k);
                    if (c >= 0x0900 && c <= 0x097F) { deva++; letters++; }
                    else if (Character.isLetter(c)) letters++;
                }
            }
        } catch (Exception ignored) { }
        return letters == 0 ? 1 : (double) deva / letters;
    }

    private void startOcr(final String file, final int from, final String lang, final String job) {
        ocrJob = job;
        ocrExec.execute(() -> {
            ParcelFileDescriptor fd = null;
            PdfRenderer pr = null;
            String q = JSONObject.quote(job);
            try {
                File f = new File(booksDir(), new File(file).getName());
                fd = ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
                pr = new PdfRenderer(fd);
                int n = pr.getPageCount();
                String lg = lang;
                if (!"mar".equals(lg) && !"eng".equals(lg)) {
                    Bitmap b = renderPage(pr, Math.min(n - 1, n / 3));
                    String j = recognize(b, "mar");
                    b.recycle();
                    lg = devaRatio(j) > 0.5 ? "mar" : "eng";
                }
                for (int i = Math.max(0, from); i < n; i++) {
                    while ((ocrPaused || actPaused) && job.equals(ocrJob)) Thread.sleep(400);
                    if (!job.equals(ocrJob)) return;
                    Bitmap b = renderPage(pr, i);
                    String j = recognize(b, lg);
                    b.recycle();
                    js("window.__ocrPage&&window.__ocrPage(" + q + "," + i + "," + JSONObject.quote(j) + ")");
                }
                js("window.__ocrDone&&window.__ocrDone(" + q + "," + n + "," + JSONObject.quote(lg) + ")");
            } catch (Throwable e) {
                js("window.__ocrError&&window.__ocrError(" + q + "," + JSONObject.quote(String.valueOf(e)) + ")");
            } finally {
                try { if (pr != null) pr.close(); } catch (Exception ignored) { }
                try { if (fd != null) fd.close(); } catch (Exception ignored) { }
            }
        });
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0E0E10"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !HOST.equals(r.getUrl().getHost());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                return serve(u.getPath());
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
        handleIntent(getIntent());
    }

    private WebResourceResponse serve(String path) {
        if (path == null || path.equals("/")) path = "/index.html";
        try {
            InputStream in;
            if (path.startsWith("/books/")) {
                File f = new File(booksDir(), new File(path.substring(7)).getName());
                if (!f.exists()) return notFound();
                in = new FileInputStream(f);
            } else {
                in = getAssets().open(path.substring(1));
            }
            WebResourceResponse res = new WebResourceResponse(mime(path), "UTF-8", in);
            Map<String, String> h = new HashMap<>();
            h.put("Access-Control-Allow-Origin", "*");
            h.put("Cache-Control", "no-cache");
            res.setResponseHeaders(h);
            return res;
        } catch (Exception e) {
            return notFound();
        }
    }

    private WebResourceResponse notFound() {
        WebResourceResponse r = new WebResourceResponse("text/plain", "UTF-8", new java.io.ByteArrayInputStream(new byte[0]));
        r.setStatusCodeAndReasonPhrase(404, "Not Found");
        return r;
    }

    private static String mime(String p) {
        String l = p.toLowerCase();
        if (l.endsWith(".html")) return "text/html";
        if (l.endsWith(".js") || l.endsWith(".mjs")) return "text/javascript";
        if (l.endsWith(".css")) return "text/css";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".pdf")) return "application/pdf";
        if (l.endsWith(".epub")) return "application/epub+zip";
        if (l.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private File booksDir() {
        File d = new File(getFilesDir(), "books");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri u = intent.getData();
        if (u != null) importUri(u);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != PICK) return;
        if (res != RESULT_OK || data == null) {
            js("window.__importCancel&&window.__importCancel()");
            return;
        }
        if (data.getClipData() != null) {
            for (int i = 0; i < data.getClipData().getItemCount(); i++) importUri(data.getClipData().getItemAt(i).getUri());
        } else if (data.getData() != null) {
            importUri(data.getData());
        }
    }

    private void importUri(final Uri uri) {
        new Thread(() -> {
            JSONObject o = new JSONObject();
            try {
                String name = displayName(uri);
                String lower = name.toLowerCase();
                String type = getContentResolver().getType(uri);
                String ext;
                if (lower.endsWith(".epub") || "application/epub+zip".equals(type)) ext = "epub";
                else if (lower.endsWith(".pdf") || "application/pdf".equals(type)) ext = "pdf";
                else throw new Exception("Only EPUB and PDF files are supported");
                String id = UUID.randomUUID().toString().replace("-", "").substring(0, 16);
                File out = new File(booksDir(), id + "." + ext);
                long size = 0;
                try (InputStream in = getContentResolver().openInputStream(uri);
                     OutputStream os = new FileOutputStream(out)) {
                    if (in == null) throw new Exception("Couldn't open the file");
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) { os.write(buf, 0, n); size += n; }
                }
                o.put("ok", true);
                o.put("id", id);
                o.put("file", out.getName());
                o.put("ext", ext);
                o.put("name", name);
                o.put("size", size);
            } catch (Exception e) {
                try { o.put("ok", false); o.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) { }
            }
            ui.post(() -> deliver(o));
        }).start();
    }

    private void deliver(JSONObject o) {
        synchronized (pending) {
            if (pageReady) js("window.__imported(" + JSONObject.quote(o.toString()) + ")");
            else pending.put(o);
        }
    }

    private String displayName(Uri uri) {
        String name = null;
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) name = c.getString(0);
        } catch (Exception ignored) { }
        if (name == null) name = uri.getLastPathSegment();
        return name == null ? "Untitled" : name;
    }

    private void js(String code) {
        ui.post(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    private void applyBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            if (immersive) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            } else {
                c.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(immersive
                    ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                      | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    : View.SYSTEM_UI_FLAG_VISIBLE);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyBars();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.__back?window.__back():false", v -> {
            if (!"true".equals(v)) finish();
        });
    }

    @Override
    protected void onPause() {
        actPaused = true;
        if (web != null) {
            web.evaluateJavascript("window.__flush&&window.__flush()", null);
            web.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        actPaused = false;
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.__resume&&window.__resume()", null);
        }
    }

    @Override
    protected void onDestroy() {
        ocrJob = null;
        ocrExec.shutdownNow();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    class Bridge {
        @JavascriptInterface
        public void pickBook() {
            ui.post(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/epub+zip", "application/pdf", "application/octet-stream"});
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try { startActivityForResult(i, PICK); } catch (Exception e) { js("window.__importCancel&&window.__importCancel()"); }
            });
        }

        @JavascriptInterface
        public String ready() {
            synchronized (pending) {
                pageReady = true;
                String out = pending.toString();
                while (pending.length() > 0) pending.remove(0);
                return out;
            }
        }

        @JavascriptInterface
        public boolean deleteBook(String file) {
            File f = new File(booksDir(), new File(file).getName());
            return f.delete();
        }

        @JavascriptInterface
        public void setOrientation(String mode) {
            ui.post(() -> {
                int o = ActivityInfo.SCREEN_ORIENTATION_FULL_USER;
                if ("portrait".equals(mode)) o = ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT;
                else if ("landscape".equals(mode)) o = ActivityInfo.SCREEN_ORIENTATION_USER_LANDSCAPE;
                setRequestedOrientation(o);
            });
        }

        @JavascriptInterface
        public void setImmersive(boolean on) {
            ui.post(() -> { immersive = on; applyBars(); });
        }

        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            ui.post(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void setBarColor(String hex) {
            ui.post(() -> {
                try {
                    int c = Color.parseColor(hex);
                    getWindow().setStatusBarColor(c);
                    getWindow().setNavigationBarColor(c);
                    if (Build.VERSION.SDK_INT >= 30) {
                        WindowInsetsController w = getWindow().getInsetsController();
                        boolean light = (Color.red(c) * 299 + Color.green(c) * 587 + Color.blue(c) * 114) / 1000 > 150;
                        int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        if (w != null) w.setSystemBarsAppearance(light ? mask : 0, mask);
                    }
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public String version() {
            return "1.2";
        }

        @JavascriptInterface
        public boolean hasOcr() {
            return true;
        }

        @JavascriptInterface
        public void ocrStart(String file, int from, String lang, String job) {
            startOcr(file, from, lang, job);
        }

        @JavascriptInterface
        public void ocrCancel() {
            ocrJob = null;
        }

        @JavascriptInterface
        public void ocrPause(boolean on) {
            ocrPaused = on;
        }

        @JavascriptInterface
        public void ocrImage(final String job, final int page, final String dataUrl, final String lang) {
            ocrExec.execute(() -> {
                String q = JSONObject.quote(job);
                try {
                    byte[] d = Base64.decode(dataUrl.substring(dataUrl.indexOf(',') + 1), Base64.DEFAULT);
                    Bitmap b = BitmapFactory.decodeByteArray(d, 0, d.length);
                    String j = recognize(b, lang);
                    b.recycle();
                    js("window.__ocrImg&&window.__ocrImg(" + q + "," + page + "," + JSONObject.quote(j) + ")");
                } catch (Throwable e) {
                    js("window.__ocrImg&&window.__ocrImg(" + q + "," + page + ",null)");
                }
            });
        }
    }
}
