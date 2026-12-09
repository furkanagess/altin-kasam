/**
 * `@react-native-firebase/messaging` yalnızca iOS'a bağlanır.
 * Android'de `expo-notifications` zaten FCM kullanır (Firebase konsolundan gönderilen bildirimler de
 * gelir); RNFB'nin kendi `FirebaseMessagingService`'i eklenirse Expo'nunkiyle çakışır ve Expo
 * push'larının (alarm sesi, kanal, dokununca yönlendirme) işlenişi bozulabilir.
 */
module.exports = {
  dependencies: {
    '@react-native-firebase/messaging': {
      platforms: { android: null },
    },
  },
};
