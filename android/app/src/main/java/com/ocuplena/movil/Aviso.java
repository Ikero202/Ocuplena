package com.ocuplena.movil;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Recordatorios de las citas. Se guardan en el teléfono y se vuelven a programar al encenderlo. */
public class Aviso extends BroadcastReceiver {
    private static final String CANAL = "citas";

    static void programa(Context c, String nueva) {
        SharedPreferences p = c.getSharedPreferences("avisos", Context.MODE_PRIVATE);
        AlarmManager m = c.getSystemService(AlarmManager.class);
        try {
            JSONArray antes = new JSONArray(p.getString("lista", "[]")), l = new JSONArray(nueva);
            for (int i = 0; i < antes.length(); i++) m.cancel(pendiente(c, antes.getJSONObject(i)));
            long ahora = System.currentTimeMillis();
            for (int i = 0; i < l.length(); i++) {
                JSONObject a = l.getJSONObject(i);
                if (a.getLong("t") > ahora) m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.getLong("t"), pendiente(c, a));
            }
            p.edit().putString("lista", l.toString()).apply();
        } catch (JSONException ignorado) { }
    }

    private static PendingIntent pendiente(Context c, JSONObject a) throws JSONException {
        Intent i = new Intent(c, Aviso.class).setAction("com.ocuplena.CITA").putExtra("id", a.getString("id"))
            .putExtra("titulo", a.getString("titulo")).putExtra("texto", a.getString("texto"));
        return PendingIntent.getBroadcast(c, a.getString("id").hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (!"com.ocuplena.CITA".equals(i.getAction())) {
            programa(c, c.getSharedPreferences("avisos", Context.MODE_PRIVATE).getString("lista", "[]"));
            return;
        }
        NotificationManager n = c.getSystemService(NotificationManager.class);
        n.createNotificationChannel(new NotificationChannel(CANAL, "Recordatorios de citas", NotificationManager.IMPORTANCE_HIGH));
        String id = String.valueOf(i.getStringExtra("id")), t = i.getStringExtra("texto");
        PendingIntent abre = PendingIntent.getActivity(c, 0, new Intent(c, Principal.class), PendingIntent.FLAG_IMMUTABLE);
        n.notify(id.hashCode(), new Notification.Builder(c, CANAL).setSmallIcon(R.drawable.aviso).setColor(c.getColor(R.color.marca))
            .setContentTitle(i.getStringExtra("titulo")).setContentText(t).setStyle(new Notification.BigTextStyle().bigText(t))
            .setContentIntent(abre).setAutoCancel(true).build());
    }
}
