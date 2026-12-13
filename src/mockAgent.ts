export function runMockSolarAgent(input: string): string {
  const lower = input.toLowerCase();

  if (lower.includes('alarm 039') || lower.includes('039')) {
    return 'Alarm 039 logged. This indicates a DC ground fault on the inverter. Do not restart until insulation resistance is verified above 1 megaohm.';
  }
  if (lower.includes('bess-07') || lower.includes('battery')) {
    return 'BESS-07 status confirmed: 50 kWh storage available, SOC is 85%, currently charging at 5 kW. All thermal sensors are normal.';
  }
  if (lower.includes('pv-1024') || lower.includes('inverter')) {
    return 'Site PV-1024 telemetry updated. MPPT 2 is operating at 620 V DC. Yesterday generation was 125.4 kWh.';
  }
  if (lower.includes('minus') || lower.includes('-')) {
    return 'Negative grid reading recorded. Reverse power flow detected. Verify export limit settings before making adjustments.';
  }

  return `Field report logged locally: "${input}". All equipment IDs, units, and safety flags have been saved.`;
}
