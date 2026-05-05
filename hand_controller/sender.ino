#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>
#include <Wire.h>
#include <MPU6050.h>

MPU6050 mpu;

uint8_t receiverMAC[] = {0x88, 0x56, 0xA6, 0x7D, 0xC3, 0xC4};

typedef struct {
  char device;
  float angle;
} SensorData;

SensorData data;

float smoothAngle = 0;

void onSent(const wifi_tx_info_t *info, esp_now_send_status_t status) {
  Serial.print("Send: ");
  Serial.println(status == ESP_NOW_SEND_SUCCESS ? "OK" : "FAIL");
}

bool readMPU(int16_t *ax, int16_t *ay, int16_t *az) {
  for (int i = 0; i < 3; i++) {
    mpu.getAcceleration(ax, ay, az);

    if ((*ax != 0 || *ay != 0 || *az != 0)) return true;
    delay(1);
  }
  return false;
}

void setup() {
  Serial.begin(115200);

  Wire.begin(21, 22);
  Wire.setClock(50000);

  mpu.initialize();

  Serial.println(mpu.testConnection() ? " MPU OK" : " MPU FAIL");

  WiFi.mode(WIFI_STA);
  esp_wifi_set_channel(1, WIFI_SECOND_CHAN_NONE);

  if (esp_now_init() != ESP_OK) {
    Serial.println(" ESP-NOW FAIL");
    return;
  }

  esp_now_register_send_cb(onSent);

  esp_now_peer_info_t peer = {};
  memcpy(peer.peer_addr, receiverMAC, 6);
  peer.channel = 1;
  peer.encrypt = false;

  esp_now_add_peer(&peer);

  data.device = 'H';

  Serial.println(" HAND READY");
}

void loop() {

  int16_t ax, ay, az;

  if (readMPU(&ax, &ay, &az)) {

    float rawAngle = atan2(-ax, sqrt(ay * ay + az * az)) * 180 / PI;

    if (rawAngle < 0) rawAngle = -rawAngle;

    if (rawAngle > 70) rawAngle = 70;

    smoothAngle = smoothAngle * 0.8 + rawAngle * 0.2;

    data.angle = smoothAngle;

    esp_now_send(receiverMAC, (uint8_t*)&data, sizeof(data));

    Serial.print("HAND ANGLE: ");
    Serial.println(smoothAngle);
  }

  delay(30); 
}