import { Button, Form, message, Upload } from 'antd';

import { UploadOutlined } from '@ant-design/icons';
import { useSelector } from 'react-redux';

import useLanguage from '@/locale/useLanguage';
import { selectCompanySettings } from '@/redux/settings/selectors';
import { FILE_BASE_URL } from '@/config/serverApiConfig';

export default function AppSettingForm() {
  const translate = useLanguage();
  const companySettings = useSelector(selectCompanySettings) || {};
  const logoUrl = (companySettings.company_logo as string) ?? '';
  const resolvedLogo = logoUrl
    ? /^https?:\/\//i.test(logoUrl)
      ? logoUrl
      : FILE_BASE_URL + logoUrl
    : null;

  const beforeUpload = (file: any) => {
    const isSupported =
      file.type === 'image/jpeg' ||
      file.type === 'image/png' ||
      file.type === 'image/gif' ||
      file.type === 'image/webp';
    if (!isSupported) {
      message.error('You can only upload JPG/PNG/GIF/WebP file!');
    }
    const isLt1M = file.size / 1024 / 1024 < 1;
    if (!isLt1M) {
      message.error('Image must be smaller than 1MB!');
    }
    return false;
  };
  return (
    <>
      {resolvedLogo && (
        <div style={{ marginBottom: 16 }}>
          <img
            src={resolvedLogo}
            alt="Company Logo"
            style={{ maxWidth: 200, maxHeight: 120, objectFit: 'contain' }}
          />
        </div>
      )}
      <Form.Item
        name="file"
        label="Logo"
        valuePropName="fileList"
        getValueFromEvent={(e: any) => e.fileList}
      >
        <Upload
          beforeUpload={beforeUpload}
          listType="picture"
          accept="image/png, image/jpeg, image/gif, image/webp"
          maxCount={1}
        >
          <Button icon={<UploadOutlined />}>{translate('click_to_upload')}</Button>
        </Upload>
      </Form.Item>
    </>
  );
}