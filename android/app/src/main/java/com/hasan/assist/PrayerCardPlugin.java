package com.hasan.assist;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;

/** JS bridge for the lock-screen prayer card (src/mizan/prayerCard.js). */
@CapacitorPlugin(name = "PrayerCard")
public class PrayerCardPlugin extends Plugin {
  /** set({ enabled, items: [{ at, ask, date, next, nextTime, place, done, verse }] }) */
  @PluginMethod
  public void set(PluginCall call) {
    boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
    JSArray items = call.getArray("items", new JSArray());
    PrayerCard.prefs(getContext()).edit()
        .putBoolean("enabled", enabled)
        .putString("items", items.toString())
        .apply();
    PrayerCard.refresh(getContext());
    call.resolve();
  }

  /** Answers given on the lock screen since the last call; they are cleared once read. */
  @PluginMethod
  public void takeMarks(PluginCall call) {
    String q = PrayerCard.prefs(getContext()).getString("queue", "[]");
    PrayerCard.prefs(getContext()).edit().putString("queue", "[]").apply();
    JSObject r = new JSObject();
    try { r.put("marks", new JSArray(new JSONArray(q).toString())); } catch (Exception e) { r.put("marks", new JSArray()); }
    call.resolve(r);
  }
}
