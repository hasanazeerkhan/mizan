package com.hasan.assist;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Prayer-time alarms, the card's On time / Late / Missed buttons, and restarts after a reboot. */
public class PrayerCardReceiver extends BroadcastReceiver {
  @Override
  public void onReceive(Context c, Intent i) {
    String a = i.getAction();
    if (PrayerCard.ACTION_MARK.equals(a)) {
      PrayerCard.mark(c, i.getStringExtra("date"), i.getStringExtra("prayer"), i.getStringExtra("status"));
    } else {
      PrayerCard.refresh(c); // ACTION_TICK, BOOT_COMPLETED, MY_PACKAGE_REPLACED
    }
  }
}
