package com.zebrarfidbarcode.rfid;

import android.annotation.SuppressLint;
import android.content.Context;
import android.os.AsyncTask;
import android.util.Log;

import com.zebra.rfid.api3.ACCESS_OPERATION_STATUS;
import com.zebra.rfid.api3.ENUM_TRANSPORT;
import com.zebra.rfid.api3.HANDHELD_TRIGGER_EVENT_TYPE;
import com.zebra.rfid.api3.InvalidUsageException;
import com.zebra.rfid.api3.OperationFailureException;
import com.zebra.rfid.api3.RFIDReader;
import com.zebra.rfid.api3.ReaderDevice;
import com.zebra.rfid.api3.Readers;
import com.zebra.rfid.api3.RfidEventsListener;
import com.zebra.rfid.api3.RfidReadEvents;
import com.zebra.rfid.api3.RfidStatusEvents;
import com.zebra.rfid.api3.START_TRIGGER_TYPE;
import com.zebra.rfid.api3.STATUS_EVENT_TYPE;
import com.zebra.rfid.api3.STOP_TRIGGER_TYPE;
import com.zebra.rfid.api3.TagData;
import com.zebra.rfid.api3.TagDataArray;
import com.zebra.rfid.api3.TriggerInfo;

import java.util.ArrayList;

public class RFIDReaderInterface implements RfidEventsListener {
  private final IRFIDReaderListener listener;

  private final String TAG = "RFIDReaderIml";
  private Readers readers;
  private ArrayList<ReaderDevice> availableRFIDReaderList;
  public static ReaderDevice readerDevice;
  private RFIDReader reader;

  public RFIDReaderInterface(IRFIDReaderListener listener) {
    this.listener = listener;
  }

  public ArrayList<ReaderDevice> getAvailableReaders() {
    try {
      return readers.GetAvailableRFIDReaderList();
    } catch (Exception e) {
      return new ArrayList<>();
    }
  }

  public boolean connect(Context context, String scannerName) {
    if (readers == null) {
      readers = new Readers(context, ENUM_TRANSPORT.ALL);
    }
    try {
      availableRFIDReaderList = readers.GetAvailableRFIDReaderList();
      if (availableRFIDReaderList != null && !availableRFIDReaderList.isEmpty()) {
        for (ReaderDevice rfid : availableRFIDReaderList) {
          if (rfid.getName().equals(scannerName)) {
            if (reader != null && reader.isConnected() && readerDevice != null && !scannerName.equals(readerDevice.getName())) {
              disconnect();
              readers = new Readers(context, ENUM_TRANSPORT.ALL);
            }
            readerDevice = rfid;
            reader = readerDevice.getRFIDReader();
            if (!reader.isConnected()) {
              reader.connect();
              configureReader();
            }
            return reader.isConnected();
          }
        }
      }
    } catch (InvalidUsageException | OperationFailureException e) {
      e.printStackTrace();
    }
    return isConnected();
  }

  public boolean isConnected() {
    try {
      return reader != null && reader.isConnected();
    } catch (Exception e) {
      return false;
    }
  }

  private void configureReader() {
    if (reader != null && reader.isConnected()) {
      TriggerInfo triggerInfo = new TriggerInfo();
      triggerInfo.StartTrigger.setTriggerType(START_TRIGGER_TYPE.START_TRIGGER_TYPE_IMMEDIATE);
      triggerInfo.StopTrigger.setTriggerType(STOP_TRIGGER_TYPE.STOP_TRIGGER_TYPE_IMMEDIATE);
      try {
        reader.Events.addEventsListener(this);
        reader.Events.setHandheldEvent(true);
        reader.Events.setTagReadEvent(true);
        reader.Events.setAttachTagDataWithReadEvent(false);
        reader.Config.setStartTrigger(triggerInfo.StartTrigger);
        reader.Config.setStopTrigger(triggerInfo.StopTrigger);
        reader.Actions.purgeTags();
      } catch (InvalidUsageException | OperationFailureException e) {
        e.printStackTrace();
      }
    }
  }

  @Override
  public void eventReadNotify(RfidReadEvents rfidReadEvents) {
    if (reader == null || reader.Actions == null) {
      return;
    }
    // getReadTagsEx reuses an internal TagData[100] buffer and only populates indices 0 .. getLength() - 1
    TagDataArray readTags = reader.Actions.getReadTagsEx(100);
    if (readTags != null && readTags.getTags() != null && readTags.getLength() > 0) {
      TagData[] tags = readTags.getTags();
      int count = Math.min(readTags.getLength(), tags.length);
      ArrayList<String> listTags = new ArrayList<>(count);
      for (int i = 0; i < count; i++) {
        TagData myTag = tags[i];
        if (myTag != null) {
          String tagID = myTag.getTagID();
          if (tagID != null && !tagID.isEmpty()) {
            listTags.add(tagID);
          }
        }
      }
      if (!listTags.isEmpty()) {
        listener.onRFIDRead(listTags);
      }
    }
  }

  @SuppressLint("StaticFieldLeak")
  public void eventStatusNotify(RfidStatusEvents rfidStatusEvents) {
    Log.d(TAG, "Status Notification: " + rfidStatusEvents.StatusEventData.getStatusEventType());
    if (rfidStatusEvents.StatusEventData.getStatusEventType() == STATUS_EVENT_TYPE.HANDHELD_TRIGGER_EVENT) {
      if (rfidStatusEvents.StatusEventData.HandheldTriggerEventData.getHandheldEvent() == HANDHELD_TRIGGER_EVENT_TYPE.HANDHELD_TRIGGER_PRESSED) {
        new AsyncTask<Void, Void, Void>() {
          @Override
          protected Void doInBackground(Void... voids) {
            try {
              if (reader != null && reader.Actions != null) {
                reader.Actions.purgeTags();
                reader.Actions.Inventory.perform();
              }
            } catch (InvalidUsageException | OperationFailureException e) {
              e.printStackTrace();
            }
            return null;
          }
        }.execute();
      }
      if (rfidStatusEvents.StatusEventData.HandheldTriggerEventData.getHandheldEvent() == HANDHELD_TRIGGER_EVENT_TYPE.HANDHELD_TRIGGER_RELEASED) {
        new AsyncTask<Void, Void, Void>() {
          @Override
          protected Void doInBackground(Void... voids) {
            try {
              if (reader != null && reader.Actions != null) {
                reader.Actions.Inventory.stop();
              }
            } catch (InvalidUsageException | OperationFailureException e) {
              e.printStackTrace();
            }
            return null;
          }
        }.execute();
      }
    }
  }

  public void purgeTags() {
    try {
      if (reader != null && reader.isConnected() && reader.Actions != null) {
        reader.Actions.purgeTags();
      }
    } catch (Exception e) {
      e.printStackTrace();
    }
  }

  private String getMemBankData(String memoryBankData, ACCESS_OPERATION_STATUS opStatus) {
    return (opStatus != ACCESS_OPERATION_STATUS.ACCESS_SUCCESS)
      ? opStatus.toString()
      : memoryBankData;
  }

  public void disconnect() {
    try {
      if (reader != null) {
        try {
          if (reader.Actions != null) {
            reader.Actions.Inventory.stop();
            reader.Actions.purgeTags();
          }
        } catch (Exception ignored) {
        }
        try {
          if (reader.Events != null) {
            reader.Events.removeEventsListener(this);
          }
        } catch (Exception ignored) {
        }
        if (reader.isConnected()) {
          reader.disconnect();
        }
        reader.Dispose();
        reader = null;
      }
      if (readers != null) {
        readers.Dispose();
        readers = null;
      }
      readerDevice = null;
    } catch (Exception e) {
      e.printStackTrace();
    }
  }

  public void onDestroy() {
    disconnect();
  }
}
