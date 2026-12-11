# فوتسال هاب (FutsalHub)

فوتسال هاب یک سیستم رزرو عمومی و مدیریت چندسالنی است. مشتری بدون ساخت حساب، زمین و زمان آزاد را انتخاب می‌کند و با نام و شماره تماس رزرو می‌سازد. هر سالن با عضویت‌های مستقل مدیریت می‌شود. API با Django/DRF، دیتابیس مشترک PostgreSQL و رابط با React/Vite ساخته شده است.

## پیش‌نیاز و راه‌اندازی

- Docker Desktop با Docker Compose فعال، Node.js سازگار با Vite 8 و npm.
- فایل `.env.example` را به `.env` کاپی و `DJANGO_SECRET_KEY` و `POSTGRES_PASSWORD` را با مقدارهای قوی و یکتا عوض کنید. `.env` را در Git ثبت نکنید.
- برای محیط محلی `POSTGRES_HOST=db` و پورت داخلی `5432` را نگه دارید. اگر پورت میزبان اشغال است، `POSTGRES_HOST_PORT` را تغییر دهید. `DJANGO_ALLOWED_HOSTS`، `CORS_ALLOWED_ORIGINS` و `DJANGO_CSRF_TRUSTED_ORIGINS` باید با آدرس‌های واقعی همخوان باشند.

```powershell
cd D:\project\footsal\FootsalHub
docker compose up -d --build
docker compose exec web python manage.py migrate
docker compose exec web python manage.py createsuperuser
cd Front-end
npm install
npm run dev
```

وب‌سایت در `http://localhost:5173`، API در `http://localhost:8001/api/` و Django Admin در `http://localhost:8001/admin/` است. برای میزبان دیگر، در `Front-end/.env` مقدار `VITE_API_BASE_URL` را تنظیم و Vite را دوباره اجرا کنید. در HTTPS، `JWT_COOKIE_SECURE=True`، مبدأهای دقیق CORS/CSRF و cache مشترک برای محدودیت درخواست لازم است. تنظیمات production در `Backend/config/settings/production.py` است.

## راهنمای مدیر کل

1. با حساب `createsuperuser` در `/login` وارد شوید و `/admin` را باز کنید.
2. در «ثبت سالن و مالک»، نام، شناسهٔ لاتین (`slug`)، تماس، ولایت، شهر، ناحیه و آدرس را وارد کنید.
3. برای مالک حساب تازه با نام کاربری، ایمیل و رمز ابتدایی بسازید؛ یا نام کاربری/ایمیل حساب موجود را وارد کنید.
4. فعال‌بودن سالن را تعیین و فرم را ثبت کنید. سالن، حساب مالک و `VenueMembership(owner)` در یک تراکنش ساخته می‌شوند.
5. سالن را از لیست مدیر کل فعال/غیرفعال کنید. برای مدیریت پیشرفتهٔ کاربران و سالن‌ها Django Admin نیز موجود است.
6. گزارش ۳۰ روزهٔ کل پلتفرم را در `/admin#reporting` ببینید.

ثبت عمومی `/register` همیشه حساب عادی می‌سازد و نقش مدیریتی نمی‌دهد. رمز ابتدایی مالک را از راه امن به او بدهید؛ مالک می‌تواند آن را در تنظیمات حساب تغییر دهد.

## راهنمای مالک و کارکنان سالن

مالک در `/login` وارد `/manager` می‌شود. اگر چند سالن مجاز دارد، از انتخاب‌گر هر صفحه سالن دلخواه را برمی‌گزیند؛ اگر فقط یکی دارد خودکار انتخاب می‌شود. انتخاب آخر در مرورگر حفظ می‌گردد. سرور مجوز هر درخواست را دوباره بررسی می‌کند.

- **نمای کلی `/manager`:** آمار زندهٔ رزروهای امروز و آینده، وضعیت‌ها، زمان‌های آزاد/رزروشده، زمین‌های فعال، اشغال، دریافتی، هزینه، بدهی و نمودارهای هفتگی/ماهانه.
- **سالن `/manager/venue`:** نام، توضیح، آدرس، ولایت، شهر، ناحیه، تماس، مختصات، تصویر پوششی و نشان را ویرایش کنید. تصویر JPEG/PNG/WebP حداکثر ۲ مگابایت پذیرفته می‌شود. تغییر معلومات عمومی در وب‌سایت عمومی دیده می‌شود. فعال‌سازی سالن با مدیر کل است.
- **زمین‌ها `/manager/courts`:** زمین بسازید یا نام، توضیح، وضعیت و قیمت ۹۰ دقیقه‌ای به افغانی را تغییر دهید. حذف مخرب زمین ارائه نشده است؛ برای بیرون‌بردن از رزرو آن را غیرفعال کنید.
- **زمان‌بندی `/manager/schedules`:** ساعت یا تعطیلی روزهای هفته و استثنای تاریخ مشخص (رخصتی، تعمیر، ساعت ویژه) را تعیین کنید. استثنای تاریخ بر برنامهٔ هفتگی اولویت دارد. `00:00` یعنی نیمه‌شب پایان روز کاری. تغییری که رزرو تأییدشدهٔ آینده را بیرون از ساعت کاری می‌برد با HTTP 409 رد می‌شود.
- **رزروها `/manager/bookings`:** جست‌وجوی نام، تلفن یا `FH-########` و فیلتر سالن، زمین، تاریخ، منبع و وضعیت. رزرو حضوری نام، شماره افغانستان، زمین و زمان آزاد ۹۰ دقیقه‌ای می‌خواهد. رزرو تأییدشده را می‌توان لغو و پس از پایان بازی تکمیل کرد. وضعیت پرداخت جدا است.
- **تقویم `/manager/calendar`:** روز، هفتهٔ شنبه تا جمعه و ماه خورشیدی را ببینید؛ زمان آزاد را برای رزرو حضوری و رزرو موجود را برای جزئیات، یادداشت و عملیات انتخاب کنید.
- **مشتریان `/manager/customers`:** مشتریان از نام و شمارهٔ نرمال‌شدهٔ رزروهای همان سالن گردآوری می‌شوند. جست‌وجو و سابقه، مجموع، تکمیل‌شده، لغوشده و آخرین رزرو در دسترس است. برای مهمان حساب ساخته نمی‌شود.
- **مالی `/manager/finance`:** پرداخت‌های متعدد/جزئی، هزینه و بازپرداخت را ثبت کنید. بازپرداخت به پرداخت اصلی و دلیل وصل است. اضافه‌پرداخت و بازپرداخت بیش از مبلغ پرداخت رد می‌شود. برای رزرو لغوشده پرداخت تازه ثبت نمی‌شود؛ سابقهٔ قبلی حفظ می‌گردد.
- **گزارش‌ها `/manager/reports`:** بازه و زمین را با تاریخ خورشیدی انتخاب کنید. تعداد، وضعیت، منبع، زمین، روز، ساعت‌های پُرطرفدار، اشغال و در صورت مجوز ارقام مالی را ببینید. «دریافت Excel» فایل `.xlsx` می‌دهد؛ «چاپ / ذخیره PDF» صفحهٔ مناسب چاپ راست‌به‌چپ را در مرورگر باز می‌کند. بازهٔ هر درخواست حداکثر ۳۶۷ روز است.
- **کارکنان `/manager/staff`:** مالک حساب کارمند می‌سازد یا حساب موجود را در عضویت سالن وصل می‌کند. نقش، مجوزهای مالی/پرداخت/لغو و فعال‌بودن عضویت قابل تغییر است. غیرفعال‌سازی، تاریخچه را حذف نمی‌کند.
- **حساب `/account/settings`:** پروفایل و رمز عبور را تغییر دهید. تغییر رمز توکن‌های تازه‌سازی قبلی را باطل می‌کند.

## راهنمای مشتری عمومی

از `/venues` سالن را بر اساس ولایت، شهر، ناحیه یا نام پیدا کنید. زمین و تاریخ خورشیدی را برگزینید؛ زمان‌های آزاد ۹۰ دقیقه‌ای نشان داده می‌شود. نام و شماره تماس افغانستان را وارد و رزرو را ثبت کنید. حساب یا ایمیل لازم نیست. پس از موفقیت، شماره مرجع `FH-########` و قیمت توافق‌شده دیده می‌شود. رزرو عمومی بی‌درنگ تأیید می‌شود. اگر کسی همان زمان را هم‌زمان بگیرد، HTTP 409 می‌آید و باید زمان دیگری انتخاب شود.

## ساختار داده و قواعد

`User` با `VenueMembership` به یک یا چند `Venue` وصل می‌شود. هر سالن چند `Court` دارد؛ هر زمین `CourtSchedule` هفتگی، `CourtScheduleException` تاریخ‌دار و `Booking` دارد. `Booking` می‌تواند مشتری ثبت‌شده یا مهمان با نام و تلفن داشته باشد. `Payment` به رزرو، `Refund` به پرداخت، `Expense` به سالن و `ManagementAudit` به سالن و عامل عملیات وصل است.

مدت رزروهای تازه ۹۰ دقیقه ثابت است و مدت رزروهای قدیمی تغییر نمی‌کند. قیمت جاری در `Court.price_90_minutes` و قیمت هنگام ساخت در `Booking.agreed_price` نگهداری می‌شود؛ تغییر بعدی قیمت، گذشته را تغییر نمی‌دهد. قیمت تاریخی رکوردهای پیش از این مهاجرت نامعلوم بود و مقدار پیش‌فرض صفر برای آن‌ها نگهداری شد؛ قیمت ساختگی استنتاج نشده است. مبلغ‌ها `Decimal` و واحد پول افغانی (AFN) است.

رزروهای `pending` و `confirmed` زمان زمین را اشغال می‌کنند. قید PostgreSQL به نام `prevent_overlapping_active_bookings` تداخل هم‌زمان را نیز منع می‌کند. استثنای تاریخ بر برنامهٔ هفتگی اولویت دارد. وضعیت رزرو و پرداخت مستقل‌اند. باقیمانده = قیمت توافق‌شده − پرداخت‌ها + بازپرداخت‌ها (حداقل صفر). ارزش رزرو شامل رزروهای تأیید/تکمیل‌شده است؛ دریافتی، پرداخت‌های ثبت‌شده در بازه است؛ نتیجهٔ نقدی خالص = دریافتی − بازپرداخت − هزینه. این عدد سود حسابداری نیست. اشغال نسبت دقیقه‌های رزروشده به ظرفیت برنامه‌ریزی‌شدهٔ نوبت‌های ۹۰ دقیقه‌ای است. زمان در دیتابیس با نوع استاندارد ذخیره و در رابط با `Asia/Kabul` و ماه‌های حمل تا حوت نمایش داده می‌شود.

### ماتریس دسترسی

| نقش | سالن/کارکنان | زمین و برنامه | رزرو و مشتری | پرداخت/هزینه | گزارش مالی |
| --- | --- | --- | --- | --- | --- |
| مدیر کل | همه | همه | همه | همه | همه |
| مالک سالن | سالن خودش | بلی | بلی | بلی | بلی |
| مدیر سالن | خیر | بلی | بلی | فقط مجوز صریح | فقط مجوز صریح |
| پذیرش | خیر | مشاهدهٔ مربوط | رزرو حضوری و مشتری؛ لغو با مجوز صریح | پرداخت با مجوز صریح | خیر |
| مدیر مالی | خیر | مشاهدهٔ مربوط | مشاهدهٔ رزرو | بلی | بلی |
| مشتری عمومی | خیر | زمان‌های عمومی | رزرو مهمان | خیر | خیر |

مدیر سالن به گزارش عملیاتی دسترسی دارد؛ دادهٔ مالی آن فقط با `can_view_finances` می‌آید. مجوزهای اختیاری عضویت `can_view_finances`، `can_record_payments` و `can_cancel_bookings` هستند. این‌ها دسترسی به سالن دیگر نمی‌دهند. فقط Django superuser دسترسی سراسری دارد؛ `is_staff` به‌تنهایی کافی نیست. مالک نمی‌تواند superuser بسازد یا نقش مالک دیگر را تغییر دهد. queryها، فایل Excel و عملیات مالی با سالن مجاز محدود می‌شوند. API زمان‌های عمومی معلومات مشتری را نشان نمی‌دهد.

## مسیرهای API

همهٔ مسیرها زیر `/api/` هستند. درخواست‌های مدیریتی به JWT در کوکی `HttpOnly` و CSRF معتبر نیاز دارند. `GET /api/auth/csrf/` توکن CSRF را فراهم می‌کند.

| بخش | مسیرها |
| --- | --- |
| هویت | `auth/register/`, `auth/login/`, `auth/token/refresh/`, `auth/logout/`, `auth/me/`, `auth/profile/`, `auth/password/` |
| عمومی | `venues/`, `venues/locations/`, `venues/cities/`, `venues/{slug}/`, `bookings/availability/`, `bookings/` |
| سالن | `venues/manage/`, `venues/manage/{id}/`, `venues/manage/{id}/courts/`, `venues/courts/{id}/`, `venues/courts/{id}/schedules/`, `venues/schedules/{id}/`, `venues/courts/{id}/exceptions/`, `venues/exceptions/{id}/` |
| کارکنان | `venues/manage/{id}/memberships/`, `venues/memberships/{id}/`, `venues/manage/{id}/staff/` |
| رزرو مدیر | `bookings/manage/`, `bookings/manage/manual/`, `bookings/{id}/`, `bookings/{id}/status/` |
| داشبورد و سوابق سالن | `bookings/manage/venues/{id}/dashboard/`, `customers/`, `payments/`, `refunds/`, `expenses/`, `reports/` (همه پس از پیشوند سالن) |
| مدیر کل | `platform/overview/`, `platform/users/`, `platform/venues/onboard/`, `platform/reports/` |

فیلترهای رزرو مدیر: `venue`, `court`, `date`, `start`, `end`, `status`, `source`, `search`. گزارش: `start`, `end`, `court`, `export=xlsx`. تاریخ API میلادی `YYYY-MM-DD` است و رابط آن را از/به تقویم خورشیدی تبدیل می‌کند. فهرست‌های DRF صفحه‌بندی ۲۰ رکوردی دارند؛ رابط رزرو همهٔ صفحه‌ها را برای نمای انتخابی می‌خواند.

## بررسی و عیب‌یابی

```powershell
cd D:\project\footsal\FootsalHub
docker compose exec -T web python manage.py check
docker compose exec -T web python manage.py makemigrations --check --dry-run
docker compose exec -T web python manage.py test accounts venues bookings --keepdb --noinput
cd Front-end
npm test
npm run lint
npm run build
```

- اگر API وصل نشد، `docker compose ps` و `docker compose logs web` را بررسی کنید؛ PostgreSQL باید سالم و پورت 8001 آزاد باشد.
- پاسخ 401 یعنی نشست وجود ندارد/منقضی شده؛ 403 یعنی مجوز کافی یا CSRF معتبر نیست؛ 404 برای دادهٔ سالن غیرمجاز نیز می‌آید؛ 409 یعنی تداخل رزرو یا برنامه؛ 429 یعنی محدودیت درخواست.
- اگر سالن عمومی دیده نمی‌شود، فعال‌بودن سالن و زمین را بررسی کنید. اگر زمان خالی دیده نمی‌شود، برنامهٔ هفتگی و استثنای تاریخ را بررسی کنید.
- در سرور production، throttling حافظهٔ محلی کافی نیست؛ cache مشترک و محدودیت درخواست در reverse proxy تنظیم کنید.

## پشتیبان‌گیری و بازیابی

پیش از تغییر مهم، از دیتابیس زنده پشتیبان بگیرید. در PowerShell از پوشهٔ پروژه:

```powershell
docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/futsalhub.backup'
docker compose cp db:/tmp/futsalhub.backup .\futsalhub.backup
```

فایل پشتیبان را در جای امن نگه دارید. بازیابی آزمایشی را فقط در دیتابیس **جداگانه و خالی** انجام دهید:

```powershell
docker compose cp .\futsalhub.backup db:/tmp/futsalhub.backup
docker compose exec -T db sh -c 'createdb -U "$POSTGRES_USER" futsalhub_restore_test'
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d futsalhub_restore_test /tmp/futsalhub.backup'
```

اگر دیتابیس آزمایشی از قبل وجود دارد، نام تازه‌ای انتخاب کنید. روی دیتابیس زنده بدون تصمیم آگاهانه restore نکنید. فایل‌های آپلودی در `Backend/media/` جدا از dump دیتابیس‌اند و باید همراه پشتیبان نگهداری شوند. `docker compose down -v` حجم دادهٔ PostgreSQL را حذف می‌کند؛ آن را اجرا نکنید.

## حدود نسخهٔ حاضر

درگاه پرداخت آنلاین و ارسال دعوت‌نامه/بازیابی رمز از راه ایمیل وجود ندارد. خروجی PDF از راه چاپ مرورگر با قلم فارسی ساخته می‌شود؛ API فایل PDF مستقل تولید نمی‌کند. فهرست پرداخت، بازپرداخت و هزینه در API تا ۲۰۰ مورد اخیر برمی‌گردد؛ گزارش‌ها همهٔ رکوردهای بازه را حساب می‌کنند. اطلاعات قیمت رزروهای پیش از مهاجرت معلوم نیست و با صفر تاریخی نگهداری شده است.

### Venue announcements

From the manager dashboard, choose **اعلامیه‌ها** and select an authorized venue. Create a draft, set the start and last display day, and select the publish checkbox to show it on that venue's public page. Dates are inclusive and follow Kabul time. Clear the checkbox to hide an announcement immediately. Owners and managers may edit only their own venues' announcements. The published text is displayed on the website; it does not send email or SMS.

Existing installations must run the new migration (`docker compose exec web python manage.py migrate`) before testing the announcements page.
