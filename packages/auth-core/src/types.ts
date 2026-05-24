export interface AuthenticatedUser {
  userId: string;
  firebaseUid: string;
  email: string;
  roles: string[];
  sellerId?: string;
}

export enum UserRoleCode {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  SELLER = 'SELLER',
  CUSTOMER = 'CUSTOMER',
}
