import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';

jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(),
}));

jest.spyOn(Alert, 'alert');

describe('UploadTestResults — handleUpload', () => {
  const mockOnClose = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function renderComponent() {
    const UploadTestResults = require('../UploadTestResults').default;
    return render(<UploadTestResults onClose={mockOnClose} />);
  }

  it('shows Missing Information when fields filled but no file selected', () => {
    const { getByPlaceholderText, getByText } = renderComponent();

    fireEvent.changeText(getByPlaceholderText(/Blood Test/), 'Blood Panel');
    fireEvent.changeText(getByPlaceholderText(/YYYY-MM-DD/), '2026-02-20');

    // "Upload Results" is the exact button text
    const uploadButton = getByText('Upload Results');
    fireEvent.press(uploadButton);

    expect(Alert.alert).toHaveBeenCalledWith(
      'Missing Information',
      expect.stringContaining('fill'),
    );
  });

  it('shows Missing Information alert when all fields are empty', () => {
    const { getByText } = renderComponent();

    const uploadButton = getByText('Upload Results');
    fireEvent.press(uploadButton);

    expect(Alert.alert).toHaveBeenCalledWith(
      'Missing Information',
      expect.stringContaining('fill'),
    );
  });

  it('never calls fetch — upload is a placeholder', () => {
    (global as any).fetch = jest.fn();

    const { getByText } = renderComponent();

    const uploadButton = getByText('Upload Results');
    fireEvent.press(uploadButton);

    expect((global as any).fetch).not.toHaveBeenCalled();
    delete (global as any).fetch;
  });
});
