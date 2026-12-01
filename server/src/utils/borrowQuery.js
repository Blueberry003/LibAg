const FINE_PER_DAY = Number(process.env.FINE_PER_DAY) || 5;

const BORROW_SELECT = `
  SELECT br.id, br.book_id, br.user_id, b.title, u.full_name AS borrower,
    br.borrowed_at, br.due_date, br.returned_at, br.fine_paid,
    CASE WHEN br.returned_at IS NOT NULL THEN 'returned'
         WHEN br.due_date < CURDATE() THEN 'overdue'
         ELSE 'borrowed' END AS status,
    CASE WHEN br.returned_at IS NOT NULL THEN br.fine_amount
         ELSE GREATEST(DATEDIFF(CURDATE(), br.due_date), 0) * ${FINE_PER_DAY}
         END AS fine
  FROM borrowings br
  JOIN books b ON b.id = br.book_id
  JOIN users u ON u.id = br.user_id`;

module.exports = { BORROW_SELECT, FINE_PER_DAY };