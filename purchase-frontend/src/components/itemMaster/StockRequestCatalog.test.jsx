import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import StockRequestCatalog from './StockRequestCatalog';
import { listStockRequestCatalog, updateStockRequestCatalogEntry } from '../../api/itemMaster';

jest.mock('../../api/itemMaster', () => ({
  listStockRequestCatalog: jest.fn(), updateStockRequestCatalogEntry: jest.fn(),
}));
jest.mock('../../utils/useUiTranslation', () => () => (key, values) => key.replace('{{id}}', values?.id));

test('loads the stock request catalog on expansion and saves the selected record', async () => {
  const item = { id: 12, name: 'Stock fixture', version: 'version 1', can_edit: true, unit: 'Box' };
  listStockRequestCatalog.mockResolvedValueOnce({ items: [item], has_more: false })
    .mockResolvedValue({ items: [{ ...item, name: 'Updated fixture' }], has_more: false });
  updateStockRequestCatalogEntry.mockResolvedValue({});

  render(<StockRequestCatalog />);
  expect(listStockRequestCatalog).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Stock Request Catalog'));
  expect(await screen.findByText('Stock fixture')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Updated fixture' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save stock item' }));

  await waitFor(() => expect(updateStockRequestCatalogEntry).toHaveBeenCalledWith(12, {
    name: 'Updated fixture', brand: '', category: '', sub_category: '', description: '', expected_version: 'version 1',
  }));
  expect(await screen.findByText('Updated fixture')).toBeInTheDocument();
});

test('saves a shared stock item only after confirming the catalog-wide change', async () => {
  listStockRequestCatalog.mockResolvedValue({
    items: [{ id: 1, name: 'Shared item', institute_id: null, version: null, can_edit: true }],
    has_more: false,
  });
  updateStockRequestCatalogEntry.mockClear();
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  try {
    render(<StockRequestCatalog />);
    fireEvent.click(screen.getByText('Stock Request Catalog'));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const save = screen.getByRole('button', { name: 'Save stock item' });
    fireEvent.click(save);
    expect(updateStockRequestCatalogEntry).not.toHaveBeenCalled();
    fireEvent.click(save);
    await waitFor(() => expect(updateStockRequestCatalogEntry).toHaveBeenCalledWith(1, expect.objectContaining({ expected_version: null })));
    expect(await screen.findByText('Stock item saved.')).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledTimes(2);
  } finally {
    confirm.mockRestore();
  }
});
