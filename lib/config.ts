// Configuration validation and access for ClinicQ (Phase 4)

function validateEnv(): void {
  const missing: string[] = [];

  const baseVars = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ] as const;

  for (const key of baseVars) {
    if (!process.env[key] || process.env[key]?.trim() === "") {
      missing.push(key);
    }
  }

  // Validate SESSION_SECRET (min 32 chars)
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.trim() === "") {
    missing.push("SESSION_SECRET (missing)");
  } else if (sessionSecret.length < 32) {
    missing.push("SESSION_SECRET (must be at least 32 characters)");
  }

  if (missing.length > 0) {
    throw new Error(
      `[ClinicQ Config] Missing or invalid environment variable(s):\n${missing
        .map((k) => `  - ${k}`)
        .join("\n")}\nPlease ensure these variables are correctly configured in your .env.local file.`
    );
  }
}

// Run validation upon initialization
validateEnv();

export interface AppConfig {
  supabase: {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
  };
  auth: {
    sessionSecret: string;
    otpSecret?: string;
  };
  sms: {
    dryRun: boolean;
    fast2smsApiKey: string;
  };
  gemini: {
    apiKey: string;
  };
  ors: {
    apiKey: string;
  };
  cron: {
    secret: string;
  };
  app: {
    timezone: string;
  };
}

export const config: AppConfig = {
  supabase: {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL!,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
  },
  auth: {
    sessionSecret: process.env.SESSION_SECRET!,
    otpSecret: process.env.OTP_SECRET || "",
  },
  sms: {
    dryRun: process.env.SMS_DRY_RUN !== "false",
    fast2smsApiKey: process.env.FAST2SMS_API_KEY || "",
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || "",
  },
  ors: {
    apiKey: process.env.ORS_API_KEY || "",
  },
  cron: {
    secret: process.env.CRON_SECRET || "",
  },
  app: {
    timezone: process.env.APP_TIMEZONE || "Asia/Kolkata",
  },
};
