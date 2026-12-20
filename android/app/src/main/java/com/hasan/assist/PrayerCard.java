package com.hasan.assist;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Mizan's lock-screen prayer card: one silent, ongoing notification that says which prayer is next
 * and asks "Have you prayed …?" with On time / Late / Missed buttons. The app hands over a list of
 * items (one per prayer time, a few days ahead); an alarm at each prayer time swaps the card to the
 * next item, so it stays right even when the app is closed. Answers are kept here until the app
 * opens and reads them (takeMarks).
 */
public final class PrayerCard {
  static final String CHANNEL = "prayer_card";
  static final int NOTIFICATION_ID = 7860;
  static final String PREFS = "mizan_prayer_card";
  static final String ACTION_TICK = "com.hasan.mizan.PRAYER_CARD_TICK";
  static final String ACTION_MARK = "com.hasan.mizan.PRAYER_CARD_MARK";

  private PrayerCard() {}

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

  static JSONArray items(Context c) {
    try { return new JSONArray(prefs(c).getString("items", "[]")); } catch (Exception e) { return new JSONArray(); }
  }

  static JSONObject answers(Context c) {
    try { return new JSONObject(prefs(c).getString("answers", "{}")); } catch (Exception e) { return new JSONObject(); }
  }

  /** The item whose time has come most recently. */
  static JSONObject current(Context c) {
    JSONArray list = items(c);
    long now = System.currentTimeMillis();
    JSONObject cur = null;
    for (int i = 0; i < list.length(); i++) {
      JSONObject it = list.optJSONObject(i);
      if (it != null && it.optLong("at") <= now) cur = it;
    }
    return cur;
  }

  static void ensureChannel(Context c) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
    NotificationChannel ch = new NotificationChannel(CHANNEL, "Prayer card", NotificationManager.IMPORTANCE_LOW);
    ch.setDescription("Next prayer and \"Have you prayed?\" on the lock screen");
    ch.setLockscreenVisibility(NotificationCompat.VISIBILITY_PUBLIC);
    ch.setShowBadge(false);
    ch.setSound(null, null);
    ch.enableVibration(false);
    c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
  }

  private static PendingIntent markIntent(Context c, String date, String prayer, String status, int code) {
    Intent i = new Intent(c, PrayerCardReceiver.class).setAction(ACTION_MARK)
        .putExtra("date", date).putExtra("prayer", prayer).putExtra("status", status);
    return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
  }

  private static String label(String status) {
    if ("on".equals(status)) return "on time ✓";
    if ("late".equals(status)) return "late";
    if ("missed".equals(status)) return "missed";
    return status;
  }

  /** Post (or update in place) the card for the current item, or remove it. */
  static void show(Context c) {
    NotificationManagerCompat nm = NotificationManagerCompat.from(c);
    if (!prefs(c).getBoolean("enabled", false)) { nm.cancel(NOTIFICATION_ID); return; }
    JSONObject it = current(c);
    if (it == null) { nm.cancel(NOTIFICATION_ID); return; }
    ensureChannel(c);

    String ask = it.optString("ask", "");
    String date = it.optString("date", "");
    String status = it.optString("done", "");
    String key = date + "|" + ask;
    if (answers(c).has(key)) status = answers(c).optString(key);

    String title = "Next: " + it.optString("next") + " · " + it.optString("nextTime");
    String text = ask.isEmpty() ? it.optString("place", "")
        : status.isEmpty() ? "Have you prayed " + ask + "?"
        : ask + " marked " + label(status);
    String verse = it.optString("verse", "");

    Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
    PendingIntent openPi = open == null ? null
        : PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

    NotificationCompat.Builder b = new NotificationCompat.Builder(c, CHANNEL)
        .setSmallIcon(R.drawable.ic_stat_assist)
        .setContentTitle(title)
        .setContentText(text)
        .setStyle(new NotificationCompat.BigTextStyle().bigText(verse.isEmpty() ? text : text + "\n\n" + verse))
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setShowWhen(false)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setCategory(NotificationCompat.CATEGORY_STATUS)
        .setPriority(NotificationCompat.PRIORITY_LOW);
    if (openPi != null) b.setContentIntent(openPi);
    if (!ask.isEmpty() && status.isEmpty()) {
      b.addAction(0, "On time", markIntent(c, date, ask, "on", 1));
      b.addAction(0, "Late", markIntent(c, date, ask, "late", 2));
      b.addAction(0, "Missed", markIntent(c, date, ask, "missed", 3));
    }
    try { nm.notify(NOTIFICATION_ID, b.build()); } catch (SecurityException e) { /* notifications not allowed */ }
  }

  /** Wake up at the next item's time to swap the card. */
  static void scheduleNext(Context c) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    Intent i = new Intent(c, PrayerCardReceiver.class).setAction(ACTION_TICK);
    PendingIntent pi = PendingIntent.getBroadcast(c, 10, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    am.cancel(pi);
    if (!prefs(c).getBoolean("enabled", false)) return;
    JSONArray list = items(c);
    long now = System.currentTimeMillis();
    long next = 0;
    for (int k = 0; k < list.length(); k++) {
      long at = list.optJSONObject(k).optLong("at");
      if (at > now && (next == 0 || at < next)) next = at;
    }
    if (next == 0) return;
    boolean exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
    if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next + 1000, pi);
    else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next + 1000, pi);
  }

  static void refresh(Context c) { show(c); scheduleNext(c); }

  /** An answer from the lock screen: remember it for the app, and update the card. */
  static void mark(Context c, String date, String prayer, String status) {
    try {
      JSONObject a = answers(c);
      a.put(date + "|" + prayer, status);
      JSONArray q = new JSONArray(prefs(c).getString("queue", "[]"));
      q.put(new JSONObject().put("date", date).put("prayer", prayer).put("status", status).put("at", System.currentTimeMillis()));
      prefs(c).edit().putString("answers", a.toString()).putString("queue", q.toString()).apply();
    } catch (Exception e) { /* ignore */ }
    show(c);
  }
}
