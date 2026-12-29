export function validCpf(value: string) {
  if (!/^\d{11}$/.test(value) || /^(\d)\1{10}$/.test(value)) return false;
  for (const size of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Number(value[i]) * (size + 1 - i);
    if ((sum * 10) % 11 % 10 !== Number(value[size])) return false;
  }
  return true;
}

export function validMobile(value: string) {
  return /^(?:1[1-9]|2[12478]|3[1234578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])9\d{8}$/.test(value);
}

export function validCep(value: string) {
  return /^\d{8}$/.test(value) && value !== "00000000";
}
