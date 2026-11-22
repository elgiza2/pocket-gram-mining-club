export const TON_ADDRESS_PATTERN = /^(?:[EUk0][Qf][A-Za-z0-9_-]{46}|-?\d:[a-fA-F0-9]{64})$/;

export function isTonAddress(value: string) {
  return TON_ADDRESS_PATTERN.test(value.trim());
}
