import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import api from '../api/axios';
import '../i18n';
import OpenRequestsPage from './OpenRequestsPage';

jest.mock('../api/axios', () => ({ get: jest.fn() }));

const requests = [
  { id: 1244, status: 'Received', request_type: 'Non-Stock' },
  { id: 938, status: 'Completed', request_type: 'Non-Stock' },
  { id: 645, status: 'available_in_stock', request_type: 'Stock' },
  { id: 356, status: 'Fully Procured', request_type: 'Non-Stock' },
];

beforeEach(() => {
  api.get.mockReset();
  api.get.mockImplementation(url => Promise.resolve({ data: url === '/requests/my' ? requests : [] }));
});

const mount = (path = '/open-requests') => render(
  <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <OpenRequestsPage />
  </MemoryRouter>,
);

test('keeps received and completed requests out of the default queue and shows them under Completed', async () => {
  mount();
  await screen.findByText('#356');
  expect(screen.queryByText('#1244')).not.toBeInTheDocument();
  expect(screen.queryByText('#938')).not.toBeInTheDocument();
  expect(screen.queryByText('#645')).not.toBeInTheDocument();

  const completed = screen.getByRole('button', { name: /Completed 3/i });
  fireEvent.click(completed);
  expect(screen.getByText('#1244')).toBeInTheDocument();
  expect(screen.getByText('#938')).toBeInTheDocument();
  expect(screen.getByText('#645')).toBeInTheDocument();
  expect(screen.queryByText('#356')).not.toBeInTheDocument();

  fireEvent.click(completed);
  expect(screen.getByText('#356')).toBeInTheDocument();
  expect(screen.queryByText('#1244')).not.toBeInTheDocument();
});

test('opens a received request referenced by a notification link', async () => {
  mount('/open-requests?requestId=1244');
  expect(await screen.findByText('#1244')).toBeInTheDocument();
  await waitFor(() => expect(api.get).toHaveBeenCalledWith('/requests/1244/items'));
});
