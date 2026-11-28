import 'package:firebase_core/firebase_core.dart';

/// Configuração do ambiente, passada na compilação:
///   flutter run --flavor homolog --dart-define-from-file=env/homolog.json
///
/// As opções do Firebase vêm daqui (e não de google-services.json / GoogleService-Info.plist):
/// nenhum arquivo de configuração do Firebase fica no repositório. Os valores estão no console do
/// Firebase, em Configurações do projeto, Seus apps.
class Env {
  static const appEnv = String.fromEnvironment('APP_ENV', defaultValue: 'local');
  static const firebaseApiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const firebaseAppId = String.fromEnvironment('FIREBASE_APP_ID');
  static const firebaseMessagingSenderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
  static const firebaseProjectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const firebaseStorageBucket = String.fromEnvironment('FIREBASE_STORAGE_BUCKET');
  static const firebaseIosBundleId = String.fromEnvironment('FIREBASE_IOS_BUNDLE_ID');

  static bool get isProd => appEnv == 'prod';

  static bool get firebaseConfigured =>
      firebaseApiKey.isNotEmpty && firebaseAppId.isNotEmpty && firebaseProjectId.isNotEmpty && firebaseMessagingSenderId.isNotEmpty;

  static FirebaseOptions get firebaseOptions => FirebaseOptions(
        apiKey: firebaseApiKey,
        appId: firebaseAppId,
        messagingSenderId: firebaseMessagingSenderId,
        projectId: firebaseProjectId,
        storageBucket: firebaseStorageBucket.isEmpty ? null : firebaseStorageBucket,
        iosBundleId: firebaseIosBundleId.isEmpty ? null : firebaseIosBundleId,
      );
}
