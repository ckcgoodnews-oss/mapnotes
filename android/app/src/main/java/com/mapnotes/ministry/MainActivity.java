package com.mapnotes.ministry;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import android.widget.FrameLayout;
import android.view.ViewGroup;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends AppCompatActivity {
    private static final String HOME = "file:///android_asset/public/index.html";
    private static final int LOCATION = 1001, FILE = 1002, SAVE = 1003, OPEN = 1004;
    private static final int MAX_BYTES = 30 * 1024 * 1024;
    private WebView webView;
    private volatile boolean bridgeAllowed;
    private CredentialStore credentials;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingSave;
    private boolean documentBusy;
    private boolean pageReady;
    private String pendingDocumentResult;
    private String pendingImportContent;
    private boolean importDeliveryInFlight;
    private final ExecutorService files = Executors.newSingleThreadExecutor();

    private boolean trusted() { return webView != null && HOME.equals(webView.getUrl()); }

    private boolean credentialName(String name) {
        return "mapnotes_gmaps_api_key".equals(name) || "mapnotes_arcgis_api_key".equals(name) || "mapnotes_carto_api_key".equals(name);
    }
    public final class AndroidBridge {
        @JavascriptInterface public void appReady() {
            runOnUiThread(() -> { if (trusted()) { pageReady = true; deliverPendingDocumentEvents(); } });
        }
        @JavascriptInterface public String getMapCredential(String name) {
            if (!bridgeAllowed || !credentialName(name)) return null;
            try { return credentials.get(name); } catch (Exception e) { return null; }
        }
        @JavascriptInterface public boolean setMapCredential(String name, String value) {
            if (!bridgeAllowed || !credentialName(name) || value == null || value.length() > 8192) return false;
            try { return credentials.put(name, value); } catch (Exception e) { return false; }
        }
        @JavascriptInterface public void shareBackup(String name, String content) {
            runOnUiThread(() -> {
                if (!trusted()) return;
                if (documentBusy) { report("busy", "A document operation is already open."); return; }
                if (name == null || !name.matches("[A-Za-z0-9_.-]{1,120}") || !(name.endsWith(".mapnotes") || name.endsWith(".json")) || content == null || content.length() > MAX_BYTES) {
                    report("error", "Invalid backup filename or size."); return;
                }
                byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                if (bytes.length > MAX_BYTES) { report("error", "Backup exceeds 30 MB."); return; }
                documentBusy = true;
                files.execute(() -> {
                    try {
                        new JSONObject(content);
                        File directory = new File(getCacheDir(), "shared_backups");
                        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Could not create private share cache");
                        File[] previous = directory.listFiles();
                        if (previous != null) for (File old : previous) if (old.isFile() && System.currentTimeMillis() - old.lastModified() > 86400000L) old.delete();
                        File file = new File(directory, name);
                        try (OutputStream output = new FileOutputStream(file)) { output.write(bytes); }
                        Uri uri = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".backupfiles", file);
                        runOnUiThread(() -> {
                            documentBusy = false;
                            if (!trusted() || isFinishing() || isDestroyed()) return;
                            Intent share = new Intent(Intent.ACTION_SEND).setType("application/octet-stream")
                                .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                            share.setClipData(android.content.ClipData.newRawUri("MapNotes backup", uri));
                            try { startActivity(Intent.createChooser(share, "Share MapNotes backup"));
                                report("shared", "Backup handed to the Android share sheet. Choose Dropbox or another authorized app and verify the uploaded file there. Cloud upload is not verified."); }
                            catch (ActivityNotFoundException unavailable) { report("error", "No file-sharing application is available."); }
                        });
                    } catch (Exception error) { runOnUiThread(() -> documentBusy = false); report("error", "Could not prepare backup for sharing. Application records are unchanged."); }
                });
            });
        }
        @JavascriptInterface public void saveBackup(String name, String content) { saveExportFile(name, content); }
        @JavascriptInterface public void saveExportFile(String name, String content) {
            runOnUiThread(() -> {
                if (!trusted()) return;
                if (documentBusy) { report("busy", "A document operation is already open."); return; }
                if (name == null || !name.matches("[A-Za-z0-9_.-]{1,120}") || !(name.endsWith(".mapnotes") || name.endsWith(".json")) || content == null || content.length() > MAX_BYTES) {
                    report("error", "Invalid backup filename or size."); return;
                }
                byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                if (bytes.length > MAX_BYTES) { report("error", "Backup exceeds 30 MB."); return; }
                try { new JSONObject(content); } catch (Exception e) { report("error", "Backup must contain JSON."); return; }
                pendingSave = bytes; documentBusy = true;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(intent, SAVE); }
                catch (ActivityNotFoundException e) { pendingSave = null; documentBusy = false; report("error", "No system document provider is available."); }
            });
        }
        @JavascriptInterface public void openBackup() { openBackupUsing(Intent.ACTION_OPEN_DOCUMENT); }
        @JavascriptInterface public void openSharedBackup() { openBackupUsing(Intent.ACTION_GET_CONTENT); }
        private void openBackupUsing(String action) {
            runOnUiThread(() -> {
                if (!trusted()) return;
                if (documentBusy) { report("busy", "A document operation is already open."); return; }
                documentBusy = true;
                Intent intent = new Intent(action).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(Intent.ACTION_GET_CONTENT.equals(action) ? Intent.createChooser(intent, "Choose backup app") : intent, OPEN); }
                catch (ActivityNotFoundException e) { documentBusy = false; report("error", "No system document provider is available."); }
            });
        }
    }
    private void report(String status, String message) {
        JSONObject result = new JSONObject();
        try { result.put("status", status); result.put("message", message); } catch (Exception ignored) { return; }
        runOnUiThread(() -> { pendingDocumentResult = result.toString(); deliverPendingDocumentEvents(); });
    }
    private void deliverPendingDocumentEvents() {
        if (!pageReady || !trusted() || isFinishing() || isDestroyed()) return;
        if (pendingDocumentResult != null) {
            final String result = pendingDocumentResult;
            webView.evaluateJavascript("(function(){if(typeof window.mapnotesNativeResult!=='function')return false;window.mapnotesNativeResult(" + result + ");return true;})()", acknowledgement -> {
                if ("true".equals(acknowledgement) && result.equals(pendingDocumentResult)) pendingDocumentResult = null;
            });
        }
        if (pendingImportContent != null && !importDeliveryInFlight) {
            final String content = pendingImportContent;
            importDeliveryInFlight = true;
            webView.evaluateJavascript("(function(){if(typeof window.mapnotesNativeImport!=='function')return false;window.mapnotesNativeImport(" + JSONObject.quote(content) + ");return true;})()", acknowledgement -> {
                importDeliveryInFlight = false;
                if ("true".equals(acknowledgement) && pendingImportContent == content) pendingImportContent = null;
            });
        }
    }
    private byte[] read(Uri uri) throws IOException {
        try (InputStream input = getContentResolver().openInputStream(uri); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            if (input == null) throw new IOException("Document provider returned no input stream");
            byte[] buffer = new byte[8192]; int count;
            while ((count = input.read(buffer)) != -1) {
                if (output.size() + count > MAX_BYTES) throw new IOException("Backup exceeds 30 MB");
                output.write(buffer, 0, count);
            }
            return output.toByteArray();
        }
    }
    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) pendingDocumentResult = state.getString("pending_document_result");
        credentials = new CredentialStore(this);
        FrameLayout root = new FrameLayout(this); root.setBackgroundColor(Color.parseColor("#020617"));
        webView = new WebView(this);
        WebView.setWebContentsDebuggingEnabled(getPackageName().endsWith(".v4test") && (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        root.addView(webView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
            Insets safe = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom); return WindowInsetsCompat.CONSUMED;
        });
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true); settings.setDomStorageEnabled(true); settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true); settings.setAllowFileAccess(true); settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false); settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setUseWideViewPort(true); settings.setLoadWithOverviewMode(true); settings.setBuiltInZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                pageReady = false; importDeliveryInFlight = false;
                bridgeAllowed = HOME.equals(url); super.onPageStarted(view, url, icon);
            }
            @Override public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (HOME.equals(url)) { pageReady = true; deliverPendingDocumentEvents(); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (HOME.equals(url) || "file:///android_asset/public/help.html".equals(url)) return false;
                if (request.isForMainFrame() && "https".equals(request.getUrl().getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); } catch (ActivityNotFoundException ignored) { }
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl(); String scheme = uri.getScheme();
                if ("https".equals(scheme) || ("file".equals(scheme) && uri.toString().startsWith("file:///android_asset/public/"))) return null;
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                boolean granted = trusted() && origin.startsWith("file://") && ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
                callback.invoke(origin, granted, false);
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (!trusted()) return false;
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), FILE); }
                catch (ActivityNotFoundException e) { fileCallback.onReceiveValue(null); fileCallback = null; }
                return true;
            }
        });
        webView.loadUrl(HOME);
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED)
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data)); fileCallback = null; return;
        }
        if (request != SAVE && request != OPEN) return;
        byte[] bytes = pendingSave; pendingSave = null;
        if (result != RESULT_OK || data == null || data.getData() == null) { documentBusy = false; report("cancelled", "File selection cancelled. No application records changed."); return; }
        Uri uri = data.getData();
        if (!"content".equals(uri.getScheme())) { documentBusy = false; report("error", "Choose a system document provider."); return; }
        if (request == SAVE && bytes == null) {
            documentBusy = false;
            report("error", "Backup interrupted before writing. Your application records are unchanged. Export again and do not rely on the selected file.");
            return;
        }
        files.execute(() -> {
            try {
                if (request == SAVE) {
                    if (bytes == null) throw new IOException("Save interrupted. Please export again.");
                    try (OutputStream output = getContentResolver().openOutputStream(uri, "wt")) {
                        if (output == null) throw new IOException("Document provider returned no output stream");
                        output.write(bytes); output.flush();
                    }
                    byte[] actual;
                    try { actual = read(uri); }
                    catch (IOException | SecurityException unavailable) { report("saved", "File written and closed. Read-back unavailable; verify the file in your selected provider. Cloud synchronization is unverified."); return; }
                    if (!Arrays.equals(bytes, actual)) throw new IOException("Saved document did not match the backup. Keep your current data and retry.");
                    report("verified", "Backup written, closed and verified through the document provider. Cloud synchronization is unverified.");
                } else {
                    String content = new String(read(uri), StandardCharsets.UTF_8);
                    runOnUiThread(() -> { pendingImportContent = content; deliverPendingDocumentEvents(); });
                }
            } catch (Exception e) { report("error", "Document operation failed. Your application records are unchanged; verify provider availability and retry."); }
            finally { runOnUiThread(() -> documentBusy = false); }
        });
    }
    @Override protected void onSaveInstanceState(Bundle state) {
        if (pendingDocumentResult != null) state.putString("pending_document_result", pendingDocumentResult);
        super.onSaveInstanceState(state);
    }
    @Override protected void onDestroy() {
        pageReady = false; pendingImportContent = null; importDeliveryInFlight = false;
        if (fileCallback != null) { fileCallback.onReceiveValue(null); fileCallback = null; }
        pendingSave = null; files.shutdown();
        if (webView != null) { webView.removeJavascriptInterface("AndroidBridge"); webView.destroy(); webView = null; }
        super.onDestroy();
    }
    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }
}
