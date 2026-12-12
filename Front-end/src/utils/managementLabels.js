export const bookingStatusLabel = (value) => ({ pending: "در انتظار", confirmed: "تأییدشده", completed: "تکمیل‌شده", cancelled: "لغوشده", rejected: "ردشده" })[value] || value;
export const paymentStatusLabel = (value) => ({ unpaid: "پرداخت‌نشده", partial: "نیمه‌پرداخت", paid: "پرداخت‌شده" })[value] || value;
export const paymentMethodLabel = (value) => ({ cash: "نقدی", bank: "بانکی", other: "دیگر" })[value] || value;
export const bookingSourceLabel = (value) => ({ online: "آنلاین", manager: "حضوری" })[value] || value;
