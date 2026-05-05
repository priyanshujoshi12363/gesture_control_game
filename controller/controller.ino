#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>

typedef struct {
  char device;
  float angle;
} SensorData;

float hand = 0;
float leg = 0;

unsigned long lastSend = 0;
const int interval = 20;

void onReceive(const esp_now_recv_info_t *info, const uint8_t *data, int len) {


  SensorData incoming;
  memcpy(&incoming, data, sizeof(incoming));

  if (incoming.device == 'H') hand = incoming.angle;
  if (incoming.device == 'L') leg = incoming.angle;
}

void setup() {
  Serial.begin(115200);
  delay(1000);

  Serial.println("RECEIVER START");

  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(100);

  esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE);

  if (esp_now_init() != ESP_OK) {
    Serial.println(" ESP-NOW FAIL");
    return;
  }

  esp_now_peer_info_t peer = {};
  uint8_t broadcastAddress[] = {0xFF,0xFF,0xFF,0xFF,0xFF,0xFF};

  memcpy(peer.peer_addr, broadcastAddress, 6);
  peer.channel = 1;
  peer.encrypt = false;

  esp_now_add_peer(&peer);

  esp_now_register_recv_cb(onReceive);

  Serial.println("READY");
}

void loop() {
  if (millis() - lastSend > interval) {

    Serial.print("{\"hand\":");
    Serial.print(hand);
    Serial.print(",\"leg\":");
    Serial.print(leg);
    Serial.println("}");

    lastSend = millis();
  }
}