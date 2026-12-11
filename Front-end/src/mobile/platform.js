export const androidClient = import.meta.env.MODE === "android";
export const demoClient = androidClient && import.meta.env.VITE_FH_DEMO === "1";
