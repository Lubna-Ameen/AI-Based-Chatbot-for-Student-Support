function unavailableRisk(record) {
  const eligible = record?.verified === true && record.sourceKind !== "demo";
  return {
    status: "unavailable",
    reason: eligible ? "model_not_validated" : "verified_record_required",
  };
}

module.exports = { unavailableRisk };
