export async function submitEnrollment(
  { studentId, classId, term, idempotencyKey },
  ports
) {
  if (
    typeof idempotencyKey !== "string" ||
    idempotencyKey.length < 16 ||
    idempotencyKey.length > 64
  ) {
    return { code: "INVALID_KEY" };
  }

  const scope = `${studentId}::${term}`;
  // Array dengan urutan tetap membuat fingerprint deterministik.
  const fingerprint = JSON.stringify([studentId, classId, term]);

  const previous = await ports.idempotency.find(scope, idempotencyKey);

  if (previous) {
    // MUTASI: pemeriksaan fingerprint dinonaktifkan
    /*if (false) {
    return { code: "IDEMPOTENCY_CONFLICT" };
    }*/
   if (previous.fingerprint !== fingerprint) {
  return { code: "IDEMPOTENCY_CONFLICT" };
}
    return previous.result;
  }

  const claim = await ports.idempotency.reserve(
    scope,
    idempotencyKey,
    fingerprint
  );

  if (claim?.conflict) {
    return { code: "IDEMPOTENCY_CONFLICT" };
  }

  const reservation = await ports.seat.tryReserve(classId);

  if (reservation?.full) {
    await ports.idempotency.abort(claim.token);
    return { code: "CLASS_FULL" };
  }

  try {
    const enrollment = await ports.enrollment.save({
      studentId,
      classId,
      term
    });

    const result = {
      code: "OK",
      enrollmentId: enrollment.id
    };

    await ports.idempotency.complete(claim.token, result);
    return result;
  } catch {
    await ports.seat.release(reservation);
    await ports.idempotency.abort(claim.token);
    return { code: "SAVE_FAILED" };
  }
}
