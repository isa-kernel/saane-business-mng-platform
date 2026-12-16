declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        sessionId: string;
      };
      organization?: {
        id: string;
        name: string;
        slug: string;
        countryCode: string;
        defaultCurrency: string;
        membershipId: string;
        accessScope: "organization" | "assigned_branches";
      };
      platformAdmin?: {
        userId: string;
        accessLevel: string;
      };
    }
  }
}
export {};
