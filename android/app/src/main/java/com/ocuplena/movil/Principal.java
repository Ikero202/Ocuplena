package com.ocuplena.movil;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.TimeZone;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Ventana única: la web de Ocuplena con cámara, archivos, calendario y enlaces del teléfono. */
public class Principal extends Activity {
    private static final int FOTO = 1, CAMARA = 2, AVISOS = 3;
    private String lista;
    private WebView web;
    private View sinRed;
    private String inicio, puente = "";
    private boolean fallo;
    private ValueCallback<Uri[]> elige;
    private PermissionRequest pide;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        inicio = getString(R.string.inicio);
        try (InputStream e = getAssets().open("puente.js")) {
            java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
            byte[] t = new byte[8192];
            for (int n; (n = e.read(t)) > 0; ) o.write(t, 0, n);
            puente = new String(o.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception ignorado) { }
        FrameLayout caja = new FrameLayout(this);
        caja.setBackgroundColor(getColor(R.color.fondo));
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.fondo));
        caja.addView(web);
        sinRed = pantallaSinRed();
        caja.addView(sinRed);
        setContentView(caja);
        // Android 15 y posteriores dibujan debajo de las barras: se deja su hueco
        caja.setOnApplyWindowInsetsListener((v, i) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(s.left, s.top, s.right, s.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        WebSettings a = web.getSettings();
        a.setJavaScriptEnabled(true);
        a.setDomStorageEnabled(true);
        a.setAllowFileAccess(false);
        a.setAllowContentAccess(false);
        a.setMediaPlaybackRequiresUserGesture(false);
        a.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.addJavascriptInterface(new Puente(), "ocuNativa");
        web.setWebViewClient(new Paginas());
        web.setWebChromeClient(new Ventana());
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::atras);
        }
        if (!entrada(getIntent()) && (b == null || web.restoreState(b) == null)) web.loadUrl(inicio);
    }

    private View pantallaSinRed() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setBackgroundColor(getColor(R.color.fondo));
        TextView t = new TextView(this);
        t.setText(R.string.sin_red);
        t.setTextSize(18);
        t.setTextColor(getColor(R.color.marca));
        t.setGravity(Gravity.CENTER);
        t.setPadding(48, 0, 48, 40);
        Button r = new Button(this);
        r.setText(R.string.reintentar);
        r.setAllCaps(false);
        r.setTextColor(Color.WHITE);
        r.setBackgroundTintList(android.content.res.ColorStateList.valueOf(getColor(R.color.marca)));
        r.setOnClickListener(v -> { if (web.getUrl() == null) web.loadUrl(inicio); else web.reload(); });
        l.addView(t);
        l.addView(r, new LinearLayout.LayoutParams(-2, -2));
        l.setVisibility(View.GONE);
        return l;
    }

    private void atras() {
        if (sinRed.getVisibility() != View.VISIBLE && web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    /** Solo para Android 12 y anteriores: después se usa OnBackInvokedDispatcher (arriba). */
    @Override
    @SuppressWarnings("deprecation")
    @android.annotation.SuppressLint("GestureBackNavigation")
    public void onBackPressed() { atras(); }

    @Override
    protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); CookieManager.getInstance().flush(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onDestroy() { web.destroy(); super.onDestroy(); }

    /** Vuelta del navegador tras iniciar sesión. Lo que llega no sirve sin la clave que guarda esta aplicación. */
    private boolean entrada(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !getPackageName().equals(u.getScheme()) || !"/entrar".equals(u.getPath())) return false;
        String q = u.getEncodedQuery(), f = u.getEncodedFragment();
        i.setData(null);
        web.loadUrl(inicio + "?v=" + System.currentTimeMillis() + (q == null ? "" : "&" + q) + (f == null ? "" : "#" + f));
        return true;
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); entrada(i); }

    private boolean esNuestra(Uri u) {
        return "https".equals(u.getScheme()) && Uri.parse(inicio).getHost().equals(u.getHost());
    }

    private void fuera(Uri u) {
        String e = u.getScheme() == null ? "" : u.getScheme();
        String accion = e.equals("tel") ? Intent.ACTION_DIAL : e.equals("mailto") ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW;
        if (!e.equals("tel") && !e.equals("mailto") && !e.equals("https") && !e.equals("http")) return;
        try { startActivity(new Intent(accion, u)); } catch (Exception ignorado) { }
    }

    private void avisa(int t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

    private class Paginas extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (!r.isForMainFrame() || esNuestra(r.getUrl())) return false;
            fuera(r.getUrl());
            return true;
        }
        @Override
        public void onPageStarted(WebView v, String u, Bitmap i) { fallo = false; }
        @Override
        public void onPageFinished(WebView v, String u) {
            sinRed.setVisibility(fallo ? View.VISIBLE : View.GONE);
            if (!fallo && esNuestra(Uri.parse(u))) v.evaluateJavascript(puente, null);
        }
        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) { fallo = true; sinRed.setVisibility(View.VISIBLE); }
        }
        @Override
        public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { recreate(); return true; }
    }

    private class Ventana extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> c, FileChooserParams p) {
            if (elige != null) elige.onReceiveValue(null);
            elige = c;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
            i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try { startActivityForResult(i, FOTO); } catch (Exception e) { elige = null; return false; }
            return true;
        }
        @Override
        public void onPermissionRequest(PermissionRequest r) {
            // Solo la cámara, y solo para la propia web de Ocuplena
            boolean camara = false;
            for (String x : r.getResources()) camara |= PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x);
            if (!camara || !esNuestra(r.getOrigin())) { r.deny(); return; }
            if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            } else {
                pide = r;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMARA);
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int q, String[] p, int[] r) {
        super.onRequestPermissionsResult(q, p, r);
        if (q == AVISOS) { programa(r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED); return; }
        if (q != CAMARA || pide == null) return;
        if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) pide.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else pide.deny();
        pide = null;
    }

    @Override
    protected void onActivityResult(int q, int r, Intent d) {
        super.onActivityResult(q, r, d);
        if (q != FOTO || elige == null) return;
        Uri[] l = null;
        if (r == RESULT_OK && d != null) {
            if (d.getClipData() != null) {
                l = new Uri[d.getClipData().getItemCount()];
                for (int i = 0; i < l.length; i++) l[i] = d.getClipData().getItemAt(i).getUri();
            } else if (d.getData() != null) l = new Uri[]{d.getData()};
        }
        elige.onReceiveValue(l);
        elige = null;
    }

    /** Guarda los recordatorios que tocan y contesta a la web si están permitidos. */
    private void programa(boolean si) {
        if (lista == null) return;
        Aviso.programa(this, si ? lista : "[]");
        lista = null;
        web.evaluateJavascript("window.__ocuR&&__ocuR(" + si + ")", null);
    }

    /** Lo único que la web puede pedir a la aplicación: guardar un archivo y recordar las citas. */
    private class Puente {
        @JavascriptInterface
        public void recuerda(String t, boolean pide) {
            if (t == null || t.length() > 60_000) return;
            runOnUiThread(() -> {
                if (web.getUrl() == null || !esNuestra(Uri.parse(web.getUrl()))) return;
                lista = t;
                boolean si = Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
                if (!si && pide) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, AVISOS);
                else programa(si && getSystemService(android.app.NotificationManager.class).areNotificationsEnabled());
            });
        }
        @JavascriptInterface
        public void guarda(String nombre, String tipo, String datos) {
            if (nombre == null || datos == null || datos.length() > 20_000_000) return;
            byte[] b;
            try { b = Base64.decode(datos, Base64.DEFAULT); } catch (IllegalArgumentException e) { return; }
            String n = nombre.replaceAll("[\\\\/:*?\"<>|]", "-");
            runOnUiThread(() -> { if (!(n.endsWith(".ics") && calendario(new String(b, StandardCharsets.UTF_8)))) descarga(n, tipo, b); });
        }
    }

    /** Abre la cita en el calendario del teléfono, ya rellena. */
    private boolean calendario(String t) {
        try {
            String s = t.replaceAll("\r?\n[ \t]", "");
            Intent i = new Intent(Intent.ACTION_INSERT).setDataAndType(CalendarContract.Events.CONTENT_URI, "vnd.android.cursor.item/event")
                .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, hora(campo(s, "DTSTART")))
                .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, hora(campo(s, "DTEND")))
                .putExtra(CalendarContract.Events.TITLE, campo(s, "SUMMARY"))
                .putExtra(CalendarContract.Events.EVENT_LOCATION, campo(s, "LOCATION"));
            startActivity(i);
            return true;
        } catch (Exception e) { return false; }
    }

    /** La hora llega en hora universal (termina en Z) o en hora de Madrid. */
    private static long hora(String t) throws java.text.ParseException {
        SimpleDateFormat f = new SimpleDateFormat("yyyyMMdd'T'HHmmss", Locale.ROOT);
        f.setTimeZone(TimeZone.getTimeZone(t.endsWith("Z") ? "UTC" : "Europe/Madrid"));
        return f.parse(t).getTime();
    }

    private static String campo(String s, String c) {
        Matcher m = Pattern.compile("(?m)^" + c + "[^:\r\n]*:([^\r\n]*)").matcher(s);
        return m.find() ? m.group(1).replace("\\,", ",").replace("\\;", ";").replace("\\n", " ").replace("\\\\", "\\") : "";
    }

    private void descarga(String n, String tipo, byte[] b) {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Downloads.DISPLAY_NAME, n);
        v.put(MediaStore.Downloads.MIME_TYPE, tipo == null || tipo.isEmpty() ? "application/octet-stream" : tipo.split(";")[0]);
        Uri u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
        if (u == null) { avisa(R.string.no_guardado); return; }
        try (OutputStream o = getContentResolver().openOutputStream(u)) {
            o.write(b);
            avisa(R.string.guardado);
        } catch (Exception e) { avisa(R.string.no_guardado); }
    }
}
