export const androidClient = import.meta.env.MODE === "android";
export const demoClient = androidClient && import.meta.env.VITE_FH_DEMO === "1";

export const canUseAndroidManager = (user) =>
  androidClient && !demoClient && Boolean(user?.can_manage_venues && !user?.is_superuser);
