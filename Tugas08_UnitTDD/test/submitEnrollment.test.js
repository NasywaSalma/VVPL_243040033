import test from "node:test";
import assert from "node:assert/strict";
import { submitEnrollment } from "../src/submitEnrollment.js";

const baseRequest = () => ({
  studentId: "MHS001",
  classId: "KLS001",
  term: "2026-GANJIL",
  idempotencyKey: "abcdefghijklmnop"
});

function makeFixture({ seats = 2, saveFails = false } = {}) {
  const state = {
    seats,
    enrollments: [],
    completed: new Map(),
    claims: new Map(),
    calls: {
      find: 0, reserve: 0, complete: 0, abort: 0,
      tryReserve: 0, save: 0, release: 0
    },
    saveFails
  };

  let tokenCounter = 0;
  const ports = {
    idempotency: {
      async find(scope, key) {
        state.calls.find++;
        return state.completed.get(`${scope}|${key}`) ?? null;
      },
      async reserve(scope, key, fingerprint) {
        state.calls.reserve++;
        const mapKey = `${scope}|${key}`;
        if (state.claims.has(mapKey) || state.completed.has(mapKey)) {
          return { conflict: true };
        }
        const token = `token-${++tokenCounter}`;
        state.claims.set(mapKey, { token, fingerprint });
        return { token, mapKey };
      },
      async complete(token, result) {
        state.calls.complete++;
        const entry = [...state.claims.entries()]
          .find(([, claim]) => claim.token === token);
        assert.ok(entry, "klaim harus tersedia sebelum complete");
        const [mapKey, claim] = entry;
        state.completed.set(mapKey, {
          fingerprint: claim.fingerprint,
          result
        });
        state.claims.delete(mapKey);
      },
      async abort(token) {
        state.calls.abort++;
        const entry = [...state.claims.entries()]
          .find(([, claim]) => claim.token === token);
        if (entry) state.claims.delete(entry[0]);
      }
    },
    seat: {
      async tryReserve(classId) {
        state.calls.tryReserve++;
        if (state.seats <= 0) return { full: true };
        state.seats--;
        return { classId, reservationId: `seat-${state.calls.tryReserve}` };
      },
      async release(reservation) {
        state.calls.release++;
        assert.ok(reservation);
        state.seats++;
      }
    },
    enrollment: {
      async save(record) {
        state.calls.save++;
        if (state.saveFails) {
          state.saveFails = false;
          throw new Error("simulated save failure");
        }
        const enrollment = { ...record, id: `ENR-${state.enrollments.length + 1}` };
        state.enrollments.push(enrollment);
        return enrollment;
      }
    }
  };

  return { state, ports };
}

test("UT01 - key baru dan kursi tersedia menghasilkan satu enrollment", async () => {
  const { state, ports } = makeFixture();
  const result = await submitEnrollment(baseRequest(), ports);
  assert.deepEqual(result, { code: "OK", enrollmentId: "ENR-1" });
  assert.equal(state.enrollments.length, 1);
  assert.equal(state.seats, 1);
  assert.equal(state.calls.save, 1);
  assert.equal(state.calls.complete, 1);
});

test("UT02 - replay payload sama mengembalikan hasil pertama tanpa efek tambahan", async () => {
  const { state, ports } = makeFixture();
  const first = await submitEnrollment(baseRequest(), ports);
  const second = await submitEnrollment(baseRequest(), ports);
  assert.deepEqual(second, first);
  assert.equal(state.enrollments.length, 1);
  assert.equal(state.seats, 1);
  assert.equal(state.calls.save, 1);
  assert.equal(state.calls.tryReserve, 1);
  assert.equal(state.calls.complete, 1);
});

test("UT03 - key sama dengan classId berbeda menghasilkan conflict", async () => {
  const { state, ports } = makeFixture();
  const first = await submitEnrollment(baseRequest(), ports);
  const changed = { ...baseRequest(), classId: "KLS999" };
  const second = await submitEnrollment(changed, ports);
  assert.deepEqual(first, { code: "OK", enrollmentId: "ENR-1" });
  assert.deepEqual(second, { code: "IDEMPOTENCY_CONFLICT" });
  assert.equal(state.enrollments.length, 1);
  assert.equal(state.seats, 1);
  assert.equal(state.calls.save, 1);
});

test("UT04 - kelas penuh tidak membuat enrollment", async () => {
  const { state, ports } = makeFixture({ seats: 0 });
  const result = await submitEnrollment(baseRequest(), ports);
  assert.deepEqual(result, { code: "CLASS_FULL" });
  assert.equal(state.enrollments.length, 0);
  assert.equal(state.seats, 0);
  assert.equal(state.calls.save, 0);
  assert.equal(state.calls.abort, 1);
  assert.equal(state.claims.size, 0);
});

test("UT05 - save gagal melepas kursi sekali dan membersihkan klaim", async () => {
  const { state, ports } = makeFixture({ saveFails: true });
  const result = await submitEnrollment(baseRequest(), ports);
  assert.deepEqual(result, { code: "SAVE_FAILED" });
  assert.equal(state.seats, 2);
  assert.equal(state.enrollments.length, 0);
  assert.equal(state.calls.release, 1);
  assert.equal(state.calls.abort, 1);
  assert.equal(state.claims.size, 0);
  assert.equal(state.completed.size, 0);
});

test("UT06 - retry setelah save gagal dapat berhasil", async () => {
  const { state, ports } = makeFixture({ saveFails: true });
  const first = await submitEnrollment(baseRequest(), ports);
  const second = await submitEnrollment(baseRequest(), ports);
  assert.deepEqual(first, { code: "SAVE_FAILED" });
  assert.deepEqual(second, { code: "OK", enrollmentId: "ENR-1" });
  assert.equal(state.enrollments.length, 1);
  assert.equal(state.seats, 1);
  assert.equal(state.calls.release, 1);
  assert.equal(state.calls.save, 2);
});

test("UT07 - key panjang 15 ditolak tanpa mutasi", async () => {
  const { state, ports } = makeFixture();
  const result = await submitEnrollment(
    { ...baseRequest(), idempotencyKey: "123456789012345" }, ports
  );
  assert.deepEqual(result, { code: "INVALID_KEY" });
  assert.equal(state.calls.find, 0);
  assert.equal(state.calls.reserve, 0);
  assert.equal(state.calls.tryReserve, 0);
  assert.equal(state.calls.save, 0);
});

test("UT08 - key panjang 16 diterima", async () => {
  const { state, ports } = makeFixture();
  const result = await submitEnrollment(
    { ...baseRequest(), idempotencyKey: "1234567890123456" }, ports
  );
  assert.equal(result.code, "OK");
  assert.equal(state.enrollments.length, 1);
});

test("UT09 - key panjang 64 diterima", async () => {
  const { state, ports } = makeFixture();
  const result = await submitEnrollment(
    { ...baseRequest(), idempotencyKey: "x".repeat(64) }, ports
  );
  assert.equal(result.code, "OK");
  assert.equal(state.enrollments.length, 1);
});

test("UT10 - key panjang 65 ditolak tanpa mutasi", async () => {
  const { state, ports } = makeFixture();
  const result = await submitEnrollment(
    { ...baseRequest(), idempotencyKey: "x".repeat(65) }, ports
  );
  assert.deepEqual(result, { code: "INVALID_KEY" });
  assert.equal(state.calls.find, 0);
  assert.equal(state.calls.reserve, 0);
  assert.equal(state.calls.tryReserve, 0);
  assert.equal(state.calls.save, 0);
});

test("UT11 - key sama pada mahasiswa atau term berbeda punya scope terpisah", async () => {
  const { state, ports } = makeFixture({ seats: 4 });

  const first = await submitEnrollment(baseRequest(), ports);

  const otherStudent = await submitEnrollment(
    { ...baseRequest(), studentId: "MHS002" }, ports
  );

  const otherTerm = await submitEnrollment(
    { ...baseRequest(), term: "2027-GENAP" }, ports
  );

  assert.equal(first.code, "OK");
  assert.equal(otherStudent.code, "OK");
  assert.equal(otherTerm.code, "OK");
  assert.equal(state.enrollments.length, 3);
  assert.equal(state.seats, 1);
});

test("UT12 - replay tetap berhasil walau kursi kemudian penuh", async () => {
  const { state, ports } = makeFixture();
  const first = await submitEnrollment(baseRequest(), ports);
  state.seats = 0;
  const second = await submitEnrollment(baseRequest(), ports);
  assert.deepEqual(second, first);
  assert.equal(state.calls.tryReserve, 1);
  assert.equal(state.calls.save, 1);
  assert.equal(state.enrollments.length, 1);
});
