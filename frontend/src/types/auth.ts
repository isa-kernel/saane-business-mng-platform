export interface AuthUser { id: string; firstName: string; lastName: string; email: string; }
export interface AuthResponse { user: AuthUser; accessToken: string; tokenType: "Bearer"; expiresAt: string; }
export interface ApiEnvelope<T> { success: boolean; data: T; error?: { code?: string; message?: string }; }
export interface OrganizationSummary { id: string; name: string; slug: string; countryCode: string; defaultCurrency: string; organizationStatus: string; membershipId: string; membershipStatus: string; accessScope: string; }
export interface CurrentOrganization { id: string; name: string; slug: string; countryCode: string; defaultCurrency: string; timezone: string; membershipId: string; accessScope: string; headquarters: { id: string; code: string; name: string } | null; enabledModules: { key: string; name: string }[]; }
