import { deleteTransaction, saveTransaction } from './bank.js?v=child-transaction-editor';

export function today() {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

export function createTransactionEditor({ children = [], fixedChild = null, getClient, onSave, onDelete }) {
  const byId = id => document.getElementById(id);
  const formatter = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 2 });
  const money = value => formatter.format(value) + ' kr';
  const sheet = byId('transaction-sheet');
  const form = byId('transaction-form');
  const amountInput = form.elements.amount;
  amountInput.addEventListener('input', () => {
    const value = amountInput.value;
    const caret = amountInput.selectionStart;
    const raw = value.replace(/\s/g, '');
    if (!/^\d*(?:[,.]\d*)?$/.test(raw)) return;
    const formatted = raw.replace(/^\d+/, digits => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
    if (formatted === value) return;

    const charactersBeforeCaret = value.slice(0, caret).replace(/\s/g, '').length;
    let position = 0;
    let characters = 0;
    while (position < formatted.length && characters < charactersBeforeCaret) {
      if (formatted[position] !== ' ') characters++;
      position++;
    }
    amountInput.value = formatted;
    amountInput.setSelectionRange(position, position);
  });
  const error = byId('form-error');
  const personOptions = byId('person-options');
  if (fixedChild) {
    personOptions.classList.add('fixed-person');
    personOptions.textContent = fixedChild;
  }
  for (const child of children) {
    const label = document.createElement('label');
    label.className = 'person-option';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'person';
    radio.value = child.name;
    radio.required = true;
    const name = document.createElement('span');
    name.textContent = child.name;
    label.append(radio, name);
    personOptions.append(label);
  }

  let editing = null;
  let saving = false;
  let newTransactionId;
  const saveButton = form.querySelector('[type="submit"]');
  const deleteButton = byId('delete-transaction');
  function setSaving(pending) {
    saving = pending;
    saveButton.disabled = pending;
    deleteButton.disabled = pending;
  }

  function updateTransactionType() {
    const loan = form.elements.type.value === 'loan';
    form.elements.note.required = loan;
    byId('reason-label').textContent = loan ? 'Låneårsak' : 'Notat (valgfritt)';
  }
  function openTransaction(item = null) {
    editing = item;
    deleteButton.hidden = !item;
    newTransactionId = item ? null : crypto.randomUUID();
    form.reset();
    form.elements.date.max = today();
    form.elements.date.required = !item || Boolean(item.date);
    form.elements.date.value = item ? (item.date ?? '') : today();
    if (item) {
      form.elements.type.value = item.amount < 0 ? 'payment' : 'loan';
      if (!fixedChild) form.elements.person.value = item.child;
      amountInput.value = formatter.format(Math.abs(item.amount));
      form.elements.note.value = item.note;
    }
    byId('sheet-title').textContent = !item ? 'Ny transaksjon' :
      (item.amount < 0 ? 'Rediger tilbakebetaling' : 'Rediger utlån');
    updateTransactionType();
    error.hidden = true;
    sheet.showModal();
  }
  for (const option of form.elements.type) option.addEventListener('change', updateTransactionType);

  byId('close-sheet').addEventListener('click', () => { if (!saving) sheet.close(); });
  sheet.addEventListener('cancel', event => { if (saving) event.preventDefault(); });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving) return;
    const value = form.elements.amount.value.trim().replace(/\s/g, '').replace(',', '.');
    const amount = Number(value);
    const note = form.elements.note.value.trim();
    const transactionType = form.elements.type.value;
    error.hidden = false;
    if (!/^\d+(?:\.\d{1,2})?$/.test(value) || amount <= 0 || amount >= 1e12) {
      error.textContent = 'Skriv inn et beløp over 0 kr med opptil to desimaler.';
      return;
    }
    if (transactionType === 'loan' && !note) {
      error.textContent = 'Skriv inn en låneårsak.';
      return;
    }
    const item = {
      child: fixedChild ?? form.elements.person.value,
      date: form.elements.date.value || null,
      note,
      amount: transactionType === 'loan' ? amount : -amount
    };
    setSaving(true);
    try {
      const saved = await saveTransaction(getClient(), editing?.id ?? newTransactionId, item, Boolean(editing), fixedChild);
      onSave(saved);
      sheet.close();
    } catch {
      error.textContent = 'Kunne ikke bekrefte lagringen. Sjekk historikken eller prøv igjen.';
      return;
    } finally {
      setSaving(false);
    }
  });
  deleteButton.addEventListener('click', async () => {
    if (saving || !editing) return;
    const { id, child, amount } = editing;
    if (!window.confirm('Slette transaksjonen for ' + child + ' på ' + money(Math.abs(amount)) + '?')) return;

    error.hidden = true;
    setSaving(true);
    try {
      await deleteTransaction(getClient(), id, fixedChild);
      onDelete(id);
      sheet.close();
    } catch {
      error.textContent = 'Kunne ikke bekrefte slettingen. Last inn siden på nytt og sjekk historikken.';
      error.hidden = false;
      return;
    } finally {
      setSaving(false);
    }
  });
  return openTransaction;
}
