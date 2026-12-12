import crypto from 'crypto';
import { getDb } from '../db/connection';

export class LockService {
  private static isLocked = true;

  static hashPin(pin: string, salt?: string): { hash: string; salt: string } {
    const usedSalt = salt || crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(pin, usedSalt, 64).toString('hex');
    return { hash, salt: usedSalt };
  }

  static generateRecoveryCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    const bytes = crypto.randomBytes(12);
    for (let i = 0; i < 12; i++) {
      code += chars[bytes[i] % chars.length];
    }
    return code; // Exactamente 12 caracteres alfanuméricos sin ambigüedades
  }

  static hashRecoveryCode(code: string, salt: string): string {
    const clean = code.trim().toUpperCase();
    return crypto.scryptSync(clean, salt, 64).toString('hex');
  }

  private static getFailedAttempts(): number {
    const db = getDb();
    const row: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_failed_attempts'").get();
    return parseInt(row?.value || '0', 10);
  }

  private static setFailedAttempts(val: number): void {
    const db = getDb();
    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('pin_failed_attempts', ?)").run(String(val));
  }

  private static getLockoutUntil(): number {
    const db = getDb();
    const row: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_lockout_until'").get();
    return parseInt(row?.value || '0', 10);
  }

  private static setLockoutUntil(val: number): void {
    const db = getDb();
    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('pin_lockout_until', ?)").run(String(val));
  }

  static getStatus() {
    const db = getDb();
    const pinSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_hash'").get();
    const isSetup = Boolean(pinSetting?.value);

    const now = Date.now();
    const lockoutUntil = this.getLockoutUntil();
    let isTemporarilyBlocked = false;
    let remainingCooldownSecs = 0;

    if (lockoutUntil > now) {
      isTemporarilyBlocked = true;
      remainingCooldownSecs = Math.ceil((lockoutUntil - now) / 1000);
    }

    const timeoutSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'lock_timeout_minutes'").get();
    const timeoutMinutes = parseInt(timeoutSetting?.value || '10', 10);

    return {
      isLocked: isSetup ? this.isLocked : false,
      isSetup,
      isTemporarilyBlocked,
      remainingCooldownSecs,
      failedAttempts: this.getFailedAttempts(),
      timeoutMinutes
    };
  }

  static setupInitialPin(pin: string): { success: boolean; recoveryCode: string } {
    const db = getDb();
    const existingPin: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_hash'").get();
    if (existingPin?.value && existingPin.value.trim().length > 0) {
      throw new Error('Ya existe un PIN configurado en el sistema.');
    }

    if (!/^\d{4,6}$/.test(pin)) {
      throw new Error('El PIN debe contener exactamente entre 4 y 6 dígitos numéricos.');
    }

    const { hash, salt } = this.hashPin(pin);
    const recoveryCode = this.generateRecoveryCode();
    const recoveryHash = this.hashRecoveryCode(recoveryCode, salt);

    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('pin_hash', ?)").run(hash);
    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('pin_salt', ?)").run(salt);
    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('recovery_code_hash', ?)").run(recoveryHash);

    this.isLocked = false;
    this.setFailedAttempts(0);
    this.setLockoutUntil(0);

    return { success: true, recoveryCode };
  }

  static verifyPin(pin: string): { success: boolean; isLocked: boolean; error?: string } {
    const now = Date.now();
    const lockoutUntil = this.getLockoutUntil();

    if (lockoutUntil > now) {
      const waitSecs = Math.ceil((lockoutUntil - now) / 1000);
      throw new Error(`Demasiados intentos fallidos. Espere ${waitSecs} segundos antes de volver a intentar.`);
    }

    const db = getDb();
    const pinSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_hash'").get();
    const saltSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_salt'").get();

    if (!pinSetting?.value || !saltSetting?.value) {
      this.isLocked = false;
      return { success: true, isLocked: false };
    }

    const { hash } = this.hashPin(pin, saltSetting.value);
    if (crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(pinSetting.value))) {
      this.isLocked = false;
      this.setFailedAttempts(0);
      this.setLockoutUntil(0);
      return { success: true, isLocked: false };
    }

    // Intento fallido
    const currentFailed = this.getFailedAttempts() + 1;
    this.setFailedAttempts(currentFailed);

    if (currentFailed >= 5) {
      const penaltyLevel = currentFailed - 4; // 1, 2, 3...
      const waitTimeMs = Math.min(300000, 30000 * Math.pow(2, penaltyLevel - 1)); // 30s, 60s, 120s... max 5min
      this.setLockoutUntil(now + waitTimeMs);
      throw new Error(`PIN incorrecto. 5 intentos erróneos acumulados. Bloqueo temporal por ${Math.ceil(waitTimeMs / 1000)}s.`);
    }

    throw new Error(`PIN incorrecto. Intentos restantes antes del bloqueo temporal: ${5 - currentFailed}`);
  }

  static changePin(currentPin: string, newPin: string): { success: boolean } {
    this.verifyPin(currentPin);
    if (!/^\d{4,6}$/.test(newPin)) {
      throw new Error('El nuevo PIN debe contener entre 4 y 6 dígitos numéricos.');
    }

    const db = getDb();
    const saltSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_salt'").get();
    const salt = saltSetting?.value || crypto.randomBytes(16).toString('hex');
    const { hash } = this.hashPin(newPin, salt);

    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('pin_hash', ?)").run(hash);
    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('pin_salt', ?)").run(salt);

    return { success: true };
  }

  static recoverWithCode(recoveryCode: string, newPin: string): { success: boolean; newRecoveryCode: string } {
    const now = Date.now();
    const lockoutUntil = this.getLockoutUntil();

    if (lockoutUntil > now) {
      const waitSecs = Math.ceil((lockoutUntil - now) / 1000);
      throw new Error(`Demasiados intentos fallidos. Espere ${waitSecs} segundos antes de volver a intentar.`);
    }

    if (!/^\d{4,6}$/.test(newPin)) {
      throw new Error('El nuevo PIN debe contener entre 4 y 6 dígitos numéricos.');
    }

    const db = getDb();
    const saltSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_salt'").get();
    const recCodeSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'recovery_code_hash'").get();

    if (!saltSetting?.value || !recCodeSetting?.value) {
      throw new Error('No hay código de recuperación configurado en el sistema.');
    }

    const testHash = this.hashRecoveryCode(recoveryCode, saltSetting.value);
    if (!crypto.timingSafeEqual(Buffer.from(testHash), Buffer.from(recCodeSetting.value))) {
      const currentFailed = this.getFailedAttempts() + 1;
      this.setFailedAttempts(currentFailed);

      if (currentFailed >= 5) {
        const penaltyLevel = currentFailed - 4;
        const waitTimeMs = Math.min(300000, 30000 * Math.pow(2, penaltyLevel - 1));
        this.setLockoutUntil(now + waitTimeMs);
        throw new Error(`Código inválido. 5 intentos erróneos acumulados. Bloqueo temporal por ${Math.ceil(waitTimeMs / 1000)}s.`);
      }

      throw new Error(`Código de recuperación inválido. Intentos restantes antes del bloqueo: ${5 - currentFailed}`);
    }

    // Restablecer nuevo PIN y generar nuevo código de recuperación
    const { hash, salt } = this.hashPin(newPin);
    const newRecoveryCode = this.generateRecoveryCode();
    const newRecoveryHash = this.hashRecoveryCode(newRecoveryCode, salt);

    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('pin_hash', ?)").run(hash);
    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('pin_salt', ?)").run(salt);
    db.prepare("INSERT OR REPLACE INTO business_settings (key, value) VALUES ('recovery_code_hash', ?)").run(newRecoveryHash);

    this.isLocked = false;
    this.setFailedAttempts(0);
    this.setLockoutUntil(0);

    return { success: true, newRecoveryCode };
  }

  static lock() {
    const db = getDb();
    const pinSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_hash'").get();
    if (pinSetting?.value) {
      this.isLocked = true;
    }
    return { isLocked: this.isLocked };
  }

  static isCurrentlyLocked(): boolean {
    const db = getDb();
    const pinSetting: any = db.prepare("SELECT value FROM business_settings WHERE key = 'pin_hash'").get();
    if (!pinSetting?.value) return false;
    return this.isLocked;
  }
}
