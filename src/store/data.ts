import { reactive, watch } from 'vue';
import type { AppData, Phase, Requirement, StaffProfile } from '../types';
import { MIME_TYPES } from '../constants';
import { appDb } from '../utils/appDb';

export const store = reactive<AppData>({
  requirements: [],
  staffs: [],
});

let inited = false;

// 账号格式：3-32 位，字母/数字开头，仅允许字母/数字/._-
export const STAFF_ACCOUNT_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/;
export function isValidStaffAccount(account: string) {
  return STAFF_ACCOUNT_REGEX.test(account.trim());
}

function generateId(prefix: string) {
  // Prefer crypto.randomUUID when available
  const uuid =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  return `${prefix}_${uuid}`;
}

export function initStore() {
  if (inited) return;
  inited = true;

  void (async () => {
    try {
      // 1) 优先从两张表加载
      const [reqs, staffs] = await Promise.all([
        appDb.getAllRequirements(),
        appDb.getAllStaffs(),
      ]);
      store.requirements = Array.isArray(reqs) ? reqs : [];
      store.staffs = normalizeStaffs(staffs);
      return;
    } catch (e) {
      console.error(
        'Failed to load stored data, falling back to empty data',
        e
      );
      store.requirements = [];
      store.staffs = [];
    }
  })();

  // Watch for changes and save to IndexedDB（两张表）
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  watch(
    () => store,
    (newVal) => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        // reactive proxy 不能直接 structured clone；用 JSON 快照确保可序列化
        const snapshot = JSON.parse(JSON.stringify(newVal)) as AppData;
        void Promise.all([
          appDb.setAllRequirements(snapshot.requirements),
          appDb.setAllStaffs(snapshot.staffs),
        ]);
      }, 250);
    },
    { deep: true }
  );
}

function normalizeStaffs(raw: unknown): StaffProfile[] {
  if (!Array.isArray(raw)) return [];
  const normalized = raw
    .map((it) => {
      // 旧数据只有姓名：默认把 account 设置为 name，保证“账号主键”迁移后仍可用
      if (typeof it === 'string')
        return { name: it.trim(), account: it.trim() } satisfies StaffProfile;
      if (it && typeof it === 'object') {
        const obj = it as any;
        const name = typeof obj.name === 'string' ? obj.name : '';
        const account = typeof obj.account === 'string' ? obj.account : '';
        if (!name.trim()) return null;
        const n = name.trim();
        const acc = account.trim() || n;
        return { name: n, account: acc } satisfies StaffProfile;
      }
      return null;
    })
    .filter(Boolean) as StaffProfile[];

  // 去重：以 account 为唯一键，保留首次出现
  const seen = new Set<string>();
  return normalized.filter((s) => {
    if (!s.account) return false;
    if (seen.has(s.account)) return false;
    seen.add(s.account);
    return true;
  });
}

type RawTaskOrReq = {
  id: number;
  name: string;
  isHold?: boolean;
  bizId?: number;
};
type RawPickedRequirement = RawTaskOrReq & { tag: 'biz' | 'tech' };
type RawPeopleObject = { ldap?: string; name?: string };
type RawProcessRow = {
  id: number;
  name?: string;
  type?: number;
  people?: string;
  peopleObject?: RawPeopleObject | null;
  seperateDaysNoHoliday?: string;
  taskList?: RawTaskOrReq[];
  requireList?: RawTaskOrReq[];
};

function normalizeDateToYmd(s: string) {
  const t = s.trim();
  // Accept: YYYY.MM.DD or YYYY-MM-DD
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(t)) return t.replace(/\./g, '-');
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  return '';
}

function parseDateRange(
  raw?: string
): { startDate: string; endDate: string } | null {
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split('-').map((x) => x.trim());
  if (parts.length !== 2) return null;
  const startDate = normalizeDateToYmd(parts[0] ?? '');
  const endDate = normalizeDateToYmd(parts[1] ?? '');
  if (!startDate || !endDate) return null;
  return { startDate, endDate };
}

function mapPhaseType(rawType: unknown, rawName: unknown): Phase['type'] {
  const t = typeof rawType === 'number' ? rawType : NaN;
  if (t === 12) return 'tech_review';
  if (t === 0) return 'dev';
  if (t === 2) return 'integration';
  if (t === 6) return 'release';
  if (t === 10) return 'bug_fix';

  const name = typeof rawName === 'string' ? rawName : '';
  if (name.includes('需求') || name.includes('细评')) return 'detail_review';
  if (name.includes('方案评审')) return 'tech_review';
  if (name.includes('联调')) return 'integration';
  if (name.includes('生成上线')) return 'release';
  if (name.includes('缺陷跟进修复')) return 'bug_fix';
  if (name.includes('开发')) return 'dev';
  return 'dev';
}

function pickRequirementFromRow(
  row: RawProcessRow
): RawPickedRequirement | null {
  const req0 = Array.isArray(row.requireList) ? row.requireList[0] : null;
  if (req0 && typeof req0.id === 'number' && typeof req0.name === 'string')
    return { ...req0, tag: 'biz' };
  const task0 = Array.isArray(row.taskList) ? row.taskList[0] : null;
  if (task0 && typeof task0.id === 'number' && typeof task0.name === 'string')
    return { ...task0, tag: 'tech' };
  return null;
}

function pickStaffFromRow(row: RawProcessRow): StaffProfile | null {
  const people = typeof row.people === 'string' ? row.people.trim() : '';
  if (people) {
    const name =
      typeof row.peopleObject?.name === 'string'
        ? row.peopleObject.name.trim()
        : '';
    return { account: people, name: name || people };
  }

  const ldap =
    typeof row.peopleObject?.ldap === 'string'
      ? row.peopleObject.ldap.trim()
      : '';
  const name =
    typeof row.peopleObject?.name === 'string'
      ? row.peopleObject.name.trim()
      : '';
  if (!ldap) return null;
  return { account: ldap, name: name || ldap };
}

function ensureStaff(staff: StaffProfile) {
  const acc = staff.account.trim();
  if (!acc) return;
  const idx = store.staffs.findIndex((s) => s.account === acc);
  if (idx === -1) {
    store.staffs.push({ account: acc, name: staff.name.trim() || acc });
    return;
  }
  // 补齐姓名（已有但没 name 的情况）
  const existing = store.staffs[idx]!;
  if (!existing.name?.trim() && staff.name?.trim()) {
    existing.name = staff.name.trim();
  }
}

function ensureRequirement(reqId: string, reqName: string) {
  const id = reqId.trim();
  if (!id) return null;
  let req = store.requirements.find((r) => r.id === id) ?? null;
  if (!req) {
    req = { id, name: reqName.trim() || id, phases: [] };
    store.requirements.push(req);
    return req;
  }
  if (!req.name?.trim() && reqName.trim()) req.name = reqName.trim();
  return req;
}

function hasSamePhase(target: Requirement, p: Phase) {
  return target.phases.some(
    (x) =>
      x.type === p.type &&
      x.startDate === p.startDate &&
      x.endDate === p.endDate &&
      x.owner === p.owner &&
      (x.url ?? '') === (p.url ?? '')
  );
}

function mergeFromProcessJson(raw: unknown) {
  if (!Array.isArray(raw) || raw.length === 0) return false;

  const rows = raw as RawProcessRow[];
  const beforeReqCount = store.requirements.length;
  const beforeStaffCount = store.staffs.length;
  let imported = 0;

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;

    const pickedReq = pickRequirementFromRow(row);
    if (!pickedReq) continue;
    const reqId = String(pickedReq.id);
    const reqName = pickedReq.name;

    const dateRange = parseDateRange(row.seperateDaysNoHoliday);
    if (!dateRange) continue;

    const staff = pickStaffFromRow(row);
    if (staff) ensureStaff(staff);

    const req = ensureRequirement(reqId, reqName);
    if (!req) continue;
    // 来源标签：requireList -> biz，taskList -> tech
    if (!req.tag) {
      req.tag = pickedReq.tag;
    } else if (req.tag !== pickedReq.tag) {
      // 同一个 id 出现不同来源时不强行覆盖，避免误伤；保留首次落库的标签
      console.warn('[import] Requirement tag conflict, keep existing', {
        id: req.id,
        existing: req.tag,
        incoming: pickedReq.tag,
      });
    }

    const phase: Phase = {
      type: mapPhaseType(row.type, row.name),
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      owner: staff?.account?.trim() || '',
    };

    if (!hasSamePhase(req, phase)) {
      req.phases.push(phase);
      imported += 1;
    }
  }

  // staffs 做一次 normalize + 去重（避免 json 中重复）
  store.staffs = normalizeStaffs(store.staffs);
  return (
    imported > 0 ||
    store.requirements.length !== beforeReqCount ||
    store.staffs.length !== beforeStaffCount
  );
}

function findStaffIndexByAccount(account: string) {
  const acc = account.trim();
  return store.staffs.findIndex((s) => s.account === acc);
}

export function addStaff(name: string, account = '') {
  const trimmed = name.trim();
  const acc = account.trim();
  if (!trimmed) return false;
  if (!acc) return false;
  if (!isValidStaffAccount(acc)) return false;
  if (store.staffs.some((s) => s.account === acc)) return false;
  store.staffs.push({ name: trimmed, account: acc });
  return true;
}

export function updateStaff(
  oldAccount: string,
  payload: { name: string; account: string }
) {
  const fromAcc = oldAccount.trim();
  const toName = payload.name.trim();
  const toAcc = payload.account.trim();
  if (!fromAcc || !toName || !toAcc) return false;
  if (!isValidStaffAccount(toAcc)) return false;

  const idx = findStaffIndexByAccount(fromAcc);
  if (idx === -1) return false;

  if (fromAcc !== toAcc && store.staffs.some((s) => s.account === toAcc))
    return false;

  store.staffs[idx] = { name: toName, account: toAcc };
  // 级联更新排期 owner（账号作为关联键）
  if (fromAcc !== toAcc) {
    store.requirements.forEach((req) => {
      req.phases.forEach((p) => {
        if (p.owner === fromAcc) p.owner = toAcc;
      });
    });
  }
  return true;
}

export function deleteStaff(account: string) {
  const acc = account.trim();
  const idx = findStaffIndexByAccount(acc);
  if (idx === -1) return false;
  store.staffs.splice(idx, 1);
  // 级联：把引用该成员的排期 owner 置空（不强删排期，避免数据丢失）
  store.requirements.forEach((req) => {
    req.phases.forEach((p) => {
      if (p.owner === acc) p.owner = '';
    });
  });
  return true;
}

export function addRequirement(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const req: Requirement = {
    id: generateId('req'),
    name: trimmed,
    phases: [],
  };
  store.requirements.push(req);
  return req;
}

export function addPhaseToRequirement(reqId: string, phase: Phase) {
  const req = store.requirements.find((r) => r.id === reqId);
  if (!req) return false;
  req.phases.push(phase);
  return true;
}

export function renameRequirement(reqId: string, newName: string) {
  const trimmed = newName.trim();
  if (!trimmed) return false;
  const req = store.requirements.find((r) => r.id === reqId);
  if (!req) return false;
  req.name = trimmed;
  return true;
}

export function deleteRequirement(reqId: string) {
  const idx = store.requirements.findIndex((r) => r.id === reqId);
  if (idx === -1) return false;
  store.requirements.splice(idx, 1);
  return true;
}

export function deletePhase(reqId: string, phaseRef: Phase) {
  const req = store.requirements.find((r) => r.id === reqId);
  if (!req) return false;
  const idx = req.phases.findIndex((p) => p === phaseRef);
  if (idx === -1) return false;
  req.phases.splice(idx, 1);
  return true;
}

export function exportData() {
  const dataStr = JSON.stringify(store, null, 2);
  const blob = new Blob([dataStr], { type: MIME_TYPES.JSON });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `gantt_data_${new Date().toISOString().split('T')[0]}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function importData(file: File) {
  return new Promise<void>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const result = e.target?.result as string;
        const parsed = JSON.parse(result);
        // 1) 兼容导入“流程结构数据”（数组）：按规则补齐 staffs / requirements，并生成 phases
        if (Array.isArray(parsed)) {
          const changed = mergeFromProcessJson(parsed);
          if (changed) {
            void Promise.all([
              appDb.setAllRequirements(store.requirements),
              appDb.setAllStaffs(store.staffs),
            ]);
          }
          resolve();
          return;
        }

        // 2) 兼容导入本应用导出的结构：{ requirements, staffs }
        if (parsed?.requirements && Array.isArray(parsed.requirements)) {
          store.requirements = parsed.requirements;
          store.staffs = normalizeStaffs(parsed.staffs);
          resolve();
          return;
        }

        reject(new Error('Invalid data format'));
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsText(file);
  });
}
