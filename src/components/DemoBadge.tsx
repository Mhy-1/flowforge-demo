'use client';

import { useState } from 'react';
import { CloudOff } from 'lucide-react';
import { Modal } from './Modal';

export function DemoBadge() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="barItem demoInfo" onClick={() => setOpen(true)} aria-label="عن المحاكاة">
        <CloudOff size={16} />
        <span>محاكاة محلية</span>
      </button>
      {open && (
        <Modal title="كيف تعمل المحاكاة؟" onClose={() => setOpen(false)}>
          <p>
            أضف عقدة بالنقر أو السحب، ثم صِل مخرجها بمدخل الخطوة التالية. اختر فرع الشرط أو فعّل فشل خطوة
            من إعداداتها.
          </p>
          <p>
            يستخدم العرض بيانات تجريبية. لا يتصل بخدمة خارجية ولا يرسل رسائل أو ينفّذ الكود الذي تكتبه.
          </p>
          <p>تُحفظ المسارات في هذا المتصفّح. صدّر نسخة JSON للاحتفاظ بها، واستخدم بيانات وهمية فقط.</p>
        </Modal>
      )}
    </>
  );
}
