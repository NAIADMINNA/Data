import React from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, ShieldCheck, Users } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SignedOutLandingProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice?: string | null;
}

export function SignedOutLanding({ onSignIn, isSigningIn, notice }: SignedOutLandingProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6fa] bg-[radial-gradient(ellipse_at_top,_rgba(29,78,216,0.065),_transparent_56%)] text-slate-900">
      <header className="bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <span className="font-heading text-base sm:text-[17px] font-bold tracking-tight text-slate-900">
            ระบบจัดสรรรายชื่อเจ้าหน้าที่ตามกลุ่มงาน
          </span>
          <span className="text-xs font-medium text-slate-500">Google Sheets Sync</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-xl bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_34px_-14px_rgba(15,23,42,0.1)] overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-blue-700 via-blue-600 to-emerald-600" />

          <div className="p-7 sm:p-9 space-y-6">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-heading font-semibold text-emerald-700">
                <FileSpreadsheet className="w-4 h-4" />
                <span>เชื่อมต่อฐานข้อมูล Google Sheets</span>
              </div>
              <h1 className="font-heading text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 leading-snug">
                เข้าสู่ระบบด้วยบัญชี Google เพื่อจัดเก็บข้อมูลลง Google Sheets
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                เชื่อมต่อกับสเปรดชีต Google Sheets ของหน่วยงานเพื่ออ่านและบันทึกรายชื่อเจ้าหน้าที่
                กลุ่มงาน บทบาทหัวหน้า และสถานที่ปฏิบัติงานจริงอย่างถาวร
                ข้อมูลจะไม่หายเมื่อปิดเบราว์เซอร์และสามารถเปิดใช้งานร่วมกันได้ทุกเครื่อง
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="rounded-xl bg-slate-50/90 border border-slate-200/75 p-3.5 space-y-1">
                <FileSpreadsheet className="w-4 h-4 text-blue-700" />
                <div className="font-heading text-xs font-semibold text-slate-800">
                  เก็บลง Google Sheets
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  เปิดดู แก้ไข หรือส่งต่อข้อมูลในชีตได้ทันที
                </p>
              </div>
              <div className="rounded-xl bg-slate-50/90 border border-slate-200/75 p-3.5 space-y-1">
                <Users className="w-4 h-4 text-blue-700" />
                <div className="font-heading text-xs font-semibold text-slate-800">
                  แชร์ทีมงานได้ตรงกัน
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  เปิดจากเครื่องไหนก็เห็นรายชื่อล่าสุดชุดเดียวกัน
                </p>
              </div>
              <div className="rounded-xl bg-slate-50/90 border border-slate-200/75 p-3.5 space-y-1">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <div className="font-heading text-xs font-semibold text-slate-800">
                  ยืนยันก่อนบันทึกทุกครั้ง
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  ตรวจสอบสรุปรายการเปลี่ยนแปลงก่อนเขียนลงชีต
                </p>
              </div>
            </div>

            {notice && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200/90 px-4 py-3 text-xs text-amber-900 leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                label={isSigningIn ? 'กำลังเข้าสู่ระบบ...' : 'Sign in with Google'}
                className="w-full sm:w-auto justify-center"
              />
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>เข้าถึงเฉพาะสิทธิ์ Google Sheets เมื่อคุณอนุญาต</span>
              </span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
