import { Provider } from '@nestjs/common';
import * as admin from 'firebase-admin';

export const FIREBASE_ADMIN_APP = Symbol('FIREBASE_ADMIN_APP');

export const FirebaseAdminProvider: Provider = {
  provide: FIREBASE_ADMIN_APP,
  useFactory: () => {
    if (admin.apps.length > 0) {
      return admin.apps[0]!;
    }

    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (serviceAccountJson) {
      const credential = admin.credential.cert(JSON.parse(serviceAccountJson));
      return admin.initializeApp({ credential });
    }

    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY;
    const projectId =
      process.env.FIREBASE_PROJECT_ID ?? process.env.GOOGLE_CLOUD_PROJECT;
    if (clientEmail && privateKey && projectId) {
      const credential = admin.credential.cert({
        projectId,
        clientEmail,
        privateKey: privateKey.replace(/\\n/g, '\n'),
      });
      return admin.initializeApp({ credential, projectId });
    }

    return admin.initializeApp();
  },
};
