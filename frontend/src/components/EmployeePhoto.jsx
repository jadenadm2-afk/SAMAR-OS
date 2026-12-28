import { useEffect, useRef, useState } from 'react';
import { Avatar, Button, Modal, Slider, Space, Typography, Upload, message } from 'antd';
import { DeleteOutlined, UploadOutlined, UserOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import api from '../services/api';

/**
 * Employee avatar. Photos live in private storage, so they are fetched with the
 * authenticated API client and displayed through a short-lived object URL.
 */
export function EmployeePhoto({ employee, size = 48, shape = 'circle', style }) {
  const has = employee && employee.hasPhoto;
  const { data: url } = useQuery({
    queryKey: ['emp-photo', employee && employee.id, employee && employee.photoVersion],
    enabled: !!has,
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const res = await api.get(`/organization/employees/${employee.id}/photo`, { responseType: 'blob' });
      return URL.createObjectURL(res.data);
    },
  });
  return <Avatar size={size} shape={shape} src={has ? url : undefined} icon={<UserOutlined />} style={{ background: '#4e8b3a', flex: 'none', ...style }} />;
}

const CROP = 320;
const OUT = 400;

/** Choose → zoom/position in a square frame → upload. Output is a 400×400 JPEG. */
export function PhotoUploadModal({ employee, open, onClose, onChanged }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canvasRef = useRef(null);
  const [img, setImg] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [ox, setOx] = useState(0);
  const [oy, setOy] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setImg(null); setZoom(1); setOx(0); setOy(0);
    }
  }, [open]);

  const draw = (size, target) => {
    const c = target || canvasRef.current;
    if (!c || !img) return;
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    const base = Math.max(size / img.width, size / img.height) * zoom;
    const w = img.width * base;
    const h = img.height * base;
    const maxX = (w - size) / 2;
    const maxY = (h - size) / 2;
    const x = (size - w) / 2 + (ox / 100) * maxX;
    const y = (size - h) / 2 + (oy / 100) * maxY;
    ctx.drawImage(img, x, y, w, h);
  };

  useEffect(() => { draw(CROP); }); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (file) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { message.error(t('orgchart.photoType')); return false; }
    if (file.size > 8 * 1024 * 1024) { message.error(t('orgchart.photoSize')); return false; }
    const el = new Image();
    el.onload = () => setImg(el);
    el.src = URL.createObjectURL(file);
    return false;
  };

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['org-chart'] });
    qc.invalidateQueries({ queryKey: ['emp-photo'] });
    onChanged && onChanged();
  };

  const save = async () => {
    const out = document.createElement('canvas');
    draw(OUT, out);
    setBusy(true);
    try {
      const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.9));
      const fd = new FormData();
      fd.append('photo', blob, 'photo.jpg');
      await api.post(`/organization/employees/${employee.id}/photo`, fd);
      message.success(t('orgchart.photoSaved'));
      refresh();
      onClose();
    } catch (e) {
      message.error((e.response && e.response.data && e.response.data.message) || t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/organization/employees/${employee.id}/photo`);
      message.success(t('orgchart.photoRemoved'));
      refresh();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onCancel={onClose} title={t('orgchart.photoTitle')} width={400} destroyOnClose
      footer={[
        employee && employee.hasPhoto && <Button key="rm" danger icon={<DeleteOutlined />} loading={busy} onClick={remove}>{t('orgchart.removePhoto')}</Button>,
        <Button key="c" onClick={onClose}>{t('common.cancel')}</Button>,
        <Button key="s" type="primary" disabled={!img} loading={busy} onClick={save}>{t('common.save')}</Button>,
      ]}>
      <Space direction="vertical" align="center" style={{ width: '100%' }}>
        {img ? (
          <canvas ref={canvasRef} style={{ width: CROP, maxWidth: '100%', borderRadius: '50%', border: '3px solid #e3a92b' }} />
        ) : (
          <EmployeePhoto employee={employee} size={160} />
        )}
        <Upload accept="image/png,image/jpeg,image/webp" showUploadList={false} beforeUpload={pick}>
          <Button icon={<UploadOutlined />}>{t('orgchart.choosePhoto')}</Button>
        </Upload>
        {img && (
          <div style={{ width: 300 }}>
            <Typography.Text type="secondary">{t('orgchart.zoom')}</Typography.Text>
            <Slider min={1} max={3} step={0.05} value={zoom} onChange={setZoom} />
            <Typography.Text type="secondary">{t('orgchart.moveX')}</Typography.Text>
            <Slider min={-100} max={100} value={ox} onChange={setOx} />
            <Typography.Text type="secondary">{t('orgchart.moveY')}</Typography.Text>
            <Slider min={-100} max={100} value={oy} onChange={setOy} />
          </div>
        )}
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('orgchart.photoHint')}</Typography.Text>
      </Space>
    </Modal>
  );
}
