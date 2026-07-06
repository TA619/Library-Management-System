const API_URL = '/api';

// ========== State Management ==========
let booksData = [];
let membersData = [];
let borrowData = [];

// ========== Theme Toggle ==========
const themeToggle = document.getElementById('theme-toggle');
const htmlTag = document.documentElement;

// Check localStorage for preferred theme
const savedTheme = localStorage.getItem('theme') || 'light';
htmlTag.setAttribute('data-theme', savedTheme);

themeToggle.addEventListener('click', () => {
    const currentTheme = htmlTag.getAttribute('data-theme');
    const newTheme = currentTheme === 'light' ? 'dark' : 'light';
    htmlTag.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
});

// ========== Navigation ==========
const navLinks = document.querySelectorAll('.nav-links a');
const pageSections = document.querySelectorAll('.page-section');
const pageTitle = document.getElementById('page-title');

navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();

        // Remove active class from all links and sections
        navLinks.forEach(l => l.classList.remove('active'));
        pageSections.forEach(s => s.classList.remove('active'));

        // Add active class to clicked link and corresponding section
        e.target.classList.add('active');
        const targetId = e.target.getAttribute('data-target');
        document.getElementById(targetId).classList.add('active');

        // Update title
        pageTitle.textContent = e.target.textContent;

        // Fetch data based on section
        if (targetId === 'books') fetchBooks();
        if (targetId === 'members') fetchMembers();
        if (targetId === 'borrow') fetchBorrowRecords();
    });
});

// ========== API Calls & Rendering ==========

// --- Books ---
async function fetchBooks() {
    try {
        const response = await fetch(`${API_URL}/books`);
        booksData = await response.json();
        renderBooks();
        populateBookSuggestions();
        updateDashboard();
    } catch (error) {
        console.error('Failed to fetch books:', error);
    }
}

function renderBooks() {
    const tbody = document.querySelector('#booksTable tbody');
    tbody.innerHTML = '';

    booksData.forEach(book => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${book.BookID}</td>
            <td style="font-weight: 500;">${book.Title}</td>
            <td>${book.Author}</td>
            <td><span class="badge" style="background: var(--border-color); color: var(--text-primary);">${book.Category}</span></td>
            <td>${book.AvailableCopies}</td>
            <td>${book.TotalCopies}</td>
            <td>
                <button class="btn btn-small btn-primary" onclick="openEditBookModal(${book.BookID})">Edit</button>
                <button class="btn btn-small btn-danger" onclick="deleteBook(${book.BookID})">Delete</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function populateBookSuggestions() {
    const datalist = document.getElementById('bookSuggestions');
    datalist.innerHTML = '';

    booksData.forEach(book => {
        // Only allow selecting books with available copies
        if (book.AvailableCopies > 0) {
            const option = document.createElement('option');
            // Format: "ID - Title (Avail: X)"
            option.value = `${book.BookID} - ${book.Title} (Avail: ${book.AvailableCopies})`;
            datalist.appendChild(option);
        }
    });
}


document.getElementById('addBookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('bookTitle').value;
    const author = document.getElementById('bookAuthor').value;
    const category = document.getElementById('bookCategory').value;
    const publishedYear = parseInt(document.getElementById('bookYear').value);
    const totalCopies = parseInt(document.getElementById('bookCopies').value);

    try {
        const res = await fetch(`${API_URL}/books`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, author, category, publishedYear, totalCopies })
        });

        if (res.ok) {
            closeModal('addBookModal');
            document.getElementById('addBookForm').reset();
            fetchBooks();
        } else {
            const err = await res.json();
            alert(err.error || 'Failed to add book');
        }
    } catch (error) {
        console.error('Error adding book:', error);
    }
});

// Edit Book
function openEditBookModal(bookId) {
    console.log("Opening edit book modal for ID:", bookId);
    console.log("Current booksData:", booksData);
    const book = booksData.find(b => b.BookID === bookId || String(b.BookID) === String(bookId));
    console.log("Found book:", book);
    if (!book) {
        console.error("Book not found!");
        return;
    }

    try {
        document.getElementById('editBookId').value = book.BookID;
        document.getElementById('editBookTitle').value = book.Title;
        document.getElementById('editBookAuthor').value = book.Author;
        document.getElementById('editBookCategory').value = book.Category;
        document.getElementById('editBookYear').value = book.PublishedYear || '';
        document.getElementById('editBookCopies').value = book.TotalCopies;
        openModal('editBookModal');
    } catch (e) {
        console.error("Error setting modal values:", e);
    }
}

document.getElementById('editBookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const bookId = document.getElementById('editBookId').value;
    const title = document.getElementById('editBookTitle').value;
    const author = document.getElementById('editBookAuthor').value;
    const category = document.getElementById('editBookCategory').value;
    const publishedYear = parseInt(document.getElementById('editBookYear').value);
    const totalCopies = parseInt(document.getElementById('editBookCopies').value);

    try {
        const res = await fetch(`${API_URL}/books/${bookId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, author, category, publishedYear, totalCopies })
        });

        if (res.ok) {
            closeModal('editBookModal');
            fetchBooks();
        } else {
            const err = await res.json();
            alert(err.error || 'Failed to update book');
        }
    } catch (error) {
        console.error('Error updating book:', error);
    }
});

// Delete Book
async function deleteBook(bookId) {
    if (!confirm('Are you sure you want to delete this book? This will also delete related borrow records.')) return;
    try {
        const res = await fetch(`${API_URL}/books/${bookId}`, { method: 'DELETE' });
        if (res.ok) {
            fetchBooks();
            fetchBorrowRecords();
        } else {
            alert('Failed to delete book');
        }
    } catch (error) {
        console.error('Error deleting book:', error);
    }
}

// --- Members ---
async function fetchMembers() {
    try {
        const response = await fetch(`${API_URL}/members`);
        membersData = await response.json();
        renderMembers();
        updateDashboard();
    } catch (error) {
        console.error('Failed to fetch members:', error);
    }
}

function renderMembers() {
    const tbody = document.querySelector('#membersTable tbody');
    tbody.innerHTML = '';

    membersData.forEach(member => {
        const joinDate = new Date(member.JoinDate).toLocaleDateString();
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${member.MemberID}</td>
            <td style="font-weight: 500;">${member.Name}</td>
            <td>${member.Email}</td>
            <td>${member.Phone}</td>
            <td>${joinDate}</td>
            <td>
                <button class="btn btn-small btn-primary" onclick="openEditMemberModal(${member.MemberID})">Edit</button>
                <button class="btn btn-small btn-danger" onclick="deleteMember(${member.MemberID})">Delete</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}
// Add Member
document.getElementById('addMemberForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('memberName').value;
    const email = document.getElementById('memberEmail').value;
    const phone = document.getElementById('memberPhone').value;

    try {
        const res = await fetch(`${API_URL}/members`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, phone })
        });

        if (res.ok) {
            closeModal('addMemberModal');
            document.getElementById('addMemberForm').reset();
            fetchMembers();
        } else {
            const err = await res.json();
            alert(err.error || 'Failed to add member');
        }
    } catch (error) {
        console.error('Error adding member:', error);
    }
});

// Edit Member
function openEditMemberModal(memberId) {
    console.log("Opening edit member modal for ID:", memberId);
    console.log("Current membersData:", membersData);
    const member = membersData.find(m => m.MemberID === memberId || String(m.MemberID) === String(memberId));
    console.log("Found member:", member);
    if (!member) {
        console.error("Member not found!");
        return;
    }

    try {
        document.getElementById('editMemberId').value = member.MemberID;
        document.getElementById('editMemberName').value = member.Name;
        document.getElementById('editMemberEmail').value = member.Email;
        document.getElementById('editMemberPhone').value = member.Phone;
        openModal('editMemberModal');
    } catch (e) {
        console.error("Error opening member modal:", e);
    }
}

document.getElementById('editMemberForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const memberId = document.getElementById('editMemberId').value;
    const name = document.getElementById('editMemberName').value;
    const email = document.getElementById('editMemberEmail').value;
    const phone = document.getElementById('editMemberPhone').value;

    try {
        const res = await fetch(`${API_URL}/members/${memberId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, phone })
        });

        if (res.ok) {
            closeModal('editMemberModal');
            fetchMembers();
            fetchBorrowRecords(); // Refresh names in borrow table
        } else {
            const err = await res.json();
            alert(err.error || 'Failed to update member');
        }
    } catch (error) {
        console.error('Error updating member:', error);
    }
});

// Delete Member
async function deleteMember(memberId) {
    if (!confirm('Are you sure you want to delete this member? All their borrow records will be deleted.')) return;
    try {
        const res = await fetch(`${API_URL}/members/${memberId}`, { method: 'DELETE' });
        if (res.ok) {
            fetchMembers();
            fetchBorrowRecords();
        } else {
            alert('Failed to delete member');
        }
    } catch (error) {
        console.error('Error deleting member:', error);
    }
}

// --- Borrow & Return ---
async function fetchBorrowRecords() {
    try {
        const response = await fetch(`${API_URL}/borrow`);
        borrowData = await response.json();
        renderBorrowRecords();
        updateDashboard();
    } catch (error) {
        console.error('Failed to fetch borrow records:', error);
    }
}

function renderBorrowRecords() {
    const tbody = document.querySelector('#borrowTable tbody');
    tbody.innerHTML = '';

    borrowData.forEach(record => {
        const borrowDate = new Date(record.BorrowDate).toLocaleDateString();
        const dueDate = new Date(record.DueDate).toLocaleDateString();
        const returnDate = record.ReturnDate ? new Date(record.ReturnDate).toLocaleDateString() : '-';
        const rawPenalty = record.PenaltyFee || 0;
        const penaltyFee = rawPenalty > 0 ? `Rs. ${parseFloat(rawPenalty).toFixed(2)}` : '-';

        let statusClass = '';
        if (record.Status === 'Borrowed') statusClass = 'badge-borrowed';
        else if (record.Status === 'Returned') statusClass = 'badge-returned';
        else statusClass = 'badge-overdue';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${record.RecordID}</td>
            <td style="font-weight: 500;">${record.Title}</td>
            <td>${record.Name}</td>
            <td>${borrowDate}</td>
            <td>${dueDate}</td>
            <td>${returnDate}</td>
            <td style="color: var(--danger-color); font-weight: 600;">${penaltyFee}</td>
            <td><span class="badge ${statusClass}">${record.Status}</span></td>
            <td>
                ${(record.Status === 'Borrowed' || record.Status === 'Overdue') ?
                `<button class="btn btn-small btn-success" onclick="returnBook(${record.RecordID})">Return</button>`
                : '-'}
            </td>
        `;
        tbody.appendChild(tr);
    });
}

document.getElementById('issueBookForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawBookInput = document.getElementById('issueBookId').value;
    const memberId = document.getElementById('issueMemberId').value;
    const borrowDate = document.getElementById('borrowDate').value;
    const dueDate = document.getElementById('dueDate').value;

    // Extract BookID from the input string (e.g. "2 - 1984 (Avail: 2)" -> 2)
    // If user types raw number, it just uses the number
    const bookId = rawBookInput.split(' - ')[0].trim();

    try {
        const res = await fetch(`${API_URL}/borrow`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bookId, memberId, borrowDate, dueDate })
        });

        if (res.ok) {
            closeModal('issueBookModal');
            document.getElementById('issueBookForm').reset();
            fetchBorrowRecords();
            fetchBooks(); // Update available copies counter
        } else {
            const err = await res.json();
            alert(err.error || 'Failed to issue book');
        }
    } catch (error) {
        console.error('Error issuing book:', error);
    }
});

async function returnBook(recordId) {
    const defaultDate = new Date().toISOString().split('T')[0];
    const returnDate = prompt('Confirm return? Please enter the Return Date:', defaultDate);
    if (!returnDate) return;

    try {
        const res = await fetch(`${API_URL}/return/${recordId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ returnDate })
        });

        if (res.ok) {
            fetchBorrowRecords();
            fetchBooks();
        } else {
            const err = await res.json();
            alert(err.error || 'Failed to return book');
        }
    } catch (error) {
        console.error('Error returning book:', error);
    }
}

// ========== Dashboard Stats ==========
function updateDashboard() {
    document.getElementById('stat-total-books').textContent = booksData.reduce((sum, b) => sum + b.TotalCopies, 0) || booksData.length;
    document.getElementById('stat-total-members').textContent = membersData.length;
    document.getElementById('stat-active-borrows').textContent = borrowData.filter(r => r.Status === 'Borrowed' || r.Status === 'Overdue').length;

    const totalFees = borrowData.reduce((sum, r) => sum + (parseFloat(r.PenaltyFee) || 0), 0);
    const feeElement = document.getElementById('stat-total-fees');
    if (feeElement) {
        feeElement.textContent = totalFees > 0 ? `Rs. ${totalFees.toFixed(2)}` : 'Rs. 0';
    }
}

// ========== Modal Logic ==========
function openModal(modalId) {
    document.getElementById(modalId).classList.add('show');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('show');
}

// Close modal when clicking outside
window.onclick = function (event) {
    if (event.target.classList.contains('modal')) {
        event.target.classList.remove('show');
    }
}

// ========== Initial Load ==========
// Load all data on startup to populate dashboard
Promise.all([fetchBooks(), fetchMembers(), fetchBorrowRecords()]).then(() => {
    updateDashboard();
});
