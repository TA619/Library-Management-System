const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
require('dotenv').config();

const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json());

// Serve static frontend files (assumed frontend folder is adjacent to backend folder)
const path = require('path');
app.use(express.static(path.join(__dirname, '../frontend')));

// ======== API Endpoints ========

// --- Books Routes ---

// Get all books
app.get('/api/books', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM Books');
        res.json(rows);
    } catch (error) {
        console.error('Error fetching books:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Add a new book
app.post('/api/books', async (req, res) => {
    const { title, author, category, publishedYear, totalCopies } = req.body;
    try {
        const [result] = await db.query(
            'INSERT INTO Books (Title, Author, Category, PublishedYear, AvailableCopies, TotalCopies) VALUES (?, ?, ?, ?, ?, ?)',
            [title, author, category, publishedYear, totalCopies, totalCopies] // Initially Available == Total
        );
        res.status(201).json({ message: 'Book added successfully', id: result.insertId });
    } catch (error) {
        console.error('Error adding book:', error);
        res.status(500).json({ error: 'Failed to add book. Please check format constraints.' });
    }
});

// Edit a book
app.put('/api/books/:id', async (req, res) => {
    const bookId = req.params.id;
    const { title, author, category, publishedYear, totalCopies } = req.body;
    try {
        // We calculate the difference in copies to adjust AvailableCopies correctly
        const [oldBook] = await db.query('SELECT TotalCopies, AvailableCopies FROM Books WHERE BookID = ?', [bookId]);
        if (oldBook.length === 0) return res.status(404).json({ error: 'Book not found' });

        const copyDifference = totalCopies - oldBook[0].TotalCopies;
        const newAvailable = oldBook[0].AvailableCopies + copyDifference;

        if (newAvailable < 0) return res.status(400).json({ error: 'Cannot reduce Total Copies below currently borrowed amount' });

        await db.query(
            'UPDATE Books SET Title=?, Author=?, Category=?, PublishedYear=?, TotalCopies=?, AvailableCopies=? WHERE BookID=?',
            [title, author, category, publishedYear, totalCopies, newAvailable, bookId]
        );
        res.json({ message: 'Book updated successfully' });
    } catch (error) {
        console.error('Error updating book:', error);
        res.status(500).json({ error: 'Failed to update book.' });
    }
});

// Delete a book
app.delete('/api/books/:id', async (req, res) => {
    const bookId = req.params.id;
    try {
        // Due toON DELETE CASCADE, this will also delete related BorrowRecords
        await db.query('DELETE FROM Books WHERE BookID = ?', [bookId]);
        res.json({ message: 'Book deleted successfully' });
    } catch (error) {
        console.error('Error deleting book:', error);
        res.status(500).json({ error: 'Failed to delete book.' });
    }
});

// --- Members Routes ---

// Get all members
app.get('/api/members', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM Members');
        res.json(rows);
    } catch (error) {
        console.error('Error fetching members:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Add a new member
app.post('/api/members', async (req, res) => {
    const { name, email, phone } = req.body;
    try {
        const [result] = await db.query(
            'INSERT INTO Members (Name, Email, Phone) VALUES (?, ?, ?)',
            [name, email, phone]
        );
        res.status(201).json({ message: 'Member added successfully', id: result.insertId });
    } catch (error) {
        console.error('Error adding member:', error);
        res.status(500).json({ error: 'Failed to add member. Email might already exist.' });
    }
});

// Edit a member
app.put('/api/members/:id', async (req, res) => {
    const memberId = req.params.id;
    const { name, email, phone } = req.body;
    try {
        await db.query(
            'UPDATE Members SET Name=?, Email=?, Phone=? WHERE MemberID=?',
            [name, email, phone, memberId]
        );
        res.json({ message: 'Member updated successfully' });
    } catch (error) {
        console.error('Error updating member:', error);
        res.status(500).json({ error: 'Failed to update member. Email might already be taken.' });
    }
});

// Delete a member
app.delete('/api/members/:id', async (req, res) => {
    const memberId = req.params.id;
    try {
        // ON DELETE CASCADE will delete related BorrowRecords
        await db.query('DELETE FROM Members WHERE MemberID = ?', [memberId]);
        res.json({ message: 'Member deleted successfully' });
    } catch (error) {
        console.error('Error deleting member:', error);
        res.status(500).json({ error: 'Failed to delete member.' });
    }
});

// --- Borrow Routes ---

// Get all borrow records with details
app.get('/api/borrow', async (req, res) => {
    try {
        const query = `
            SELECT br.RecordID, b.Title, m.Name, br.BorrowDate, br.DueDate, br.ReturnDate,
                   CASE 
                       WHEN br.Status = 'Borrowed' AND CURRENT_DATE() > br.DueDate THEN 'Overdue'
                       ELSE br.Status
                   END AS Status,
                   CASE
                       WHEN br.Status = 'Borrowed' AND CURRENT_DATE() > br.DueDate THEN DATEDIFF(CURRENT_DATE(), br.DueDate) * 50
                       ELSE br.PenaltyFee
                   END AS PenaltyFee
            FROM BorrowRecords br
            JOIN Books b ON br.BookID = b.BookID
            JOIN Members m ON br.MemberID = m.MemberID
            ORDER BY br.BorrowDate DESC
        `;
        const [rows] = await db.query(query);
        res.json(rows);
    } catch (error) {
        console.error('Error fetching borrow records:', error);
        res.status(500).json({ error: 'Internal Server Error' });
    }
});

// Issue a book to a member
app.post('/api/borrow', async (req, res) => {
    const { bookId, memberId, borrowDate, dueDate } = req.body;
    // Basic validation
    if (!bookId || !memberId || !borrowDate || !dueDate) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        // Start a transaction as this involves multiple updates
        await db.query('START TRANSACTION');

        // 1. Check if the book has available copies
        const [book] = await db.query('SELECT AvailableCopies FROM Books WHERE BookID = ? FOR UPDATE', [bookId]);
        if (book.length === 0 || book[0].AvailableCopies <= 0) {
            await db.query('ROLLBACK');
            return res.status(400).json({ error: 'Book is not available for borrowing.' });
        }

        // 2. Create the borrow record
        const [result] = await db.query(
            'INSERT INTO BorrowRecords (BookID, MemberID, BorrowDate, DueDate) VALUES (?, ?, ?, ?)',
            [bookId, memberId, borrowDate, dueDate]
        );

        // 3. Decrement available copies
        await db.query('UPDATE Books SET AvailableCopies = AvailableCopies - 1 WHERE BookID = ?', [bookId]);

        await db.query('COMMIT');
        res.status(201).json({ message: 'Book issued successfully', id: result.insertId });

    } catch (error) {
        console.error('Error issuing book:', error);
        await db.query('ROLLBACK');
        res.status(500).json({ error: 'Failed to issue book.' });
    }
});

// Return a book
app.put('/api/return/:id', async (req, res) => {
    const recordId = req.params.id;
    const { returnDate } = req.body;

    try {
        await db.query('START TRANSACTION');

        // 1. Find the record and verify it hasn't already been returned
        const [record] = await db.query('SELECT * FROM BorrowRecords WHERE RecordID = ? FOR UPDATE', [recordId]);
        if (record.length === 0) {
            await db.query('ROLLBACK');
            return res.status(404).json({ error: 'Record not found' });
        }
        if (record[0].Status === 'Returned') {
            await db.query('ROLLBACK');
            return res.status(400).json({ error: 'Book already returned' });
        }

        const bookId = record[0].BookID;

        // Calculate penalty fee (Rs. 50 per late day)
        const dueDate = new Date(record[0].DueDate);
        const actualReturnDate = new Date(returnDate);
        let penaltyFee = 0;

        if (actualReturnDate > dueDate) {
            const timeDiff = actualReturnDate.getTime() - dueDate.getTime();
            const daysLate = Math.ceil(timeDiff / (1000 * 3600 * 24));
            penaltyFee = daysLate * 50;
        }

        // 2. Update record status, return date, and penalty fee
        await db.query(
            'UPDATE BorrowRecords SET Status = ?, ReturnDate = ?, PenaltyFee = ? WHERE RecordID = ?',
            ['Returned', returnDate, penaltyFee, recordId]
        );

        // 3. Increment available copies
        await db.query('UPDATE Books SET AvailableCopies = AvailableCopies + 1 WHERE BookID = ?', [bookId]);

        await db.query('COMMIT');
        res.json({ message: 'Book returned successfully' });

    } catch (error) {
        console.error('Error returning book:', error);
        await db.query('ROLLBACK');
        res.status(500).json({ error: 'Failed to return book.' });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
