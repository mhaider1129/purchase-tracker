import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import api from '../api/axios';
import { downloadWordDraft } from '../utils/contractWordTemplates';
import ContractWordDocuments from './ContractWordDocuments';

jest.mock('../api/axios', () => ({ get: jest.fn(), post: jest.fn(), patch: jest.fn() }));
jest.mock('../utils/contractWordTemplates', () => ({
  ...jest.requireActual('../utils/contractWordTemplates'),
  downloadWordDraft: jest.fn(),
}));
jest.mock('./ContractWordEditor', () => props => (
  <button type="button" onClick={() => props.onChange(2, '24 ساعة', 'Original')}>Edit {props.type}</button>
));

test('saves SLA edits on the selected contract and exports the saved Word draft', async () => {
  api.get.mockResolvedValue({ data: [] });
  api.post.mockResolvedValue({ data: { id: 701 } });
  render(<ContractWordDocuments contract={{ id: 52, contract_type: 'leasing', reference_number: 'L-52' }} />);

  await screen.findByRole('button', { name: 'Create linked SLA' });
  fireEvent.click(screen.getByRole('button', { name: 'Edit sla' }));
  fireEvent.click(screen.getByRole('button', { name: 'Create linked SLA' }));
  await screen.findByText('Draft saved.');

  expect(api.post).toHaveBeenCalledWith('/contracts/52/documents', {
    document_type: 'draft',
    title: 'Service level agreement',
    status: 'active',
    description: JSON.stringify({ version: 1, type: 'sla', edits: { 2: '24 ساعة' } }),
  });

  fireEvent.click(screen.getByRole('button', { name: 'Download SLA for printing' }));
  await waitFor(() => expect(downloadWordDraft).toHaveBeenCalledWith('sla', { 2: '24 ساعة' }, 'L-52'));
});
