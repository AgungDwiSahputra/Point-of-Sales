-- Tambah status 'ready' (Siap Diantar) pada pesanan online: new -> processing -> ready -> done / cancelled.
-- Kompatibel dengan versi aplikasi sebelumnya.

alter table online_orders
  drop constraint if exists online_orders_status_check,
  add constraint online_orders_status_check
    check (status in ('new', 'processing', 'ready', 'done', 'cancelled'));
