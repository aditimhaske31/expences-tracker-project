// frontend/app.js - Updated with better error handling and offline mode

// API Configuration
const API_URL = 'http://localhost:5000/api';
let authToken = localStorage.getItem('budget_token');
let useLocalStorage = false; // Fallback to local storage if API fails

// Application State
let currentUser = null;
let transactions = [];
let budgets = [];
let savingsGoals = [];
let charts = {};

// Check API availability
async function checkAPIAvailability() {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout
        
        const response = await fetch(`${API_URL.replace('/api', '')}/`, {
            method: 'GET',
            signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        return response.ok;
    } catch (error) {
        console.warn('API not available, using local storage mode:', error.message);
        return false;
    }
}

// Initialize API mode
(async () => {
    const apiAvailable = await checkAPIAvailability();
    if (!apiAvailable) {
        useLocalStorage = true;
        showToast('info', 'Offline Mode', 'Using local storage. Data will be saved on this device only.');
    }
})();

// API Helper Functions
async function apiCall(endpoint, options = {}) {
    // If using local storage mode, handle locally
    if (useLocalStorage) {
        return handleLocalStorageOperation(endpoint, options);
    }

    const headers = {
        'Content-Type': 'application/json',
        ...(authToken && { 'Authorization': `Bearer ${authToken}` })
    };

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

        const response = await fetch(`${API_URL}${endpoint}`, {
            ...options,
            headers: { ...headers, ...options.headers },
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
            const data = await response.json().catch(() => ({ error: 'Network error' }));
            throw new Error(data.error || 'Something went wrong');
        }

        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        
        // If fetch fails, switch to local storage mode
        if (error.name === 'AbortError' || error.message.includes('fetch')) {
            useLocalStorage = true;
            showToast('warning', 'Switched to Offline Mode', 'Your data will be saved locally.');
            return handleLocalStorageOperation(endpoint, options);
        }
        
        throw error;
    }
}

// Local Storage Handler
function handleLocalStorageOperation(endpoint, options = {}) {
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : null;

    // Auth endpoints
    if (endpoint === '/auth/login') {
        const users = JSON.parse(localStorage.getItem('budget_users') || '[]');
        const user = users.find(u => u.email === body.email && u.password === body.password);
        
        if (!user) {
            throw new Error('Invalid email or password');
        }
        
        return {
            token: 'local_token_' + Date.now(),
            user: { id: user.id, name: user.name, email: user.email }
        };
    }

    if (endpoint === '/auth/register') {
        const users = JSON.parse(localStorage.getItem('budget_users') || '[]');
        
        // Check if user exists
        if (users.find(u => u.email === body.email)) {
            throw new Error('Email already registered');
        }
        
        // Validate password (for local storage mode)
        const passwordRules = {
            minLength: body.password.length >= 8,
            hasUppercase: /[A-Z]/.test(body.password),
            hasLowercase: /[a-z]/.test(body.password),
            hasNumber: /[0-9]/.test(body.password),
            hasSpecialChar: /[@#$%&!]/.test(body.password),
            noSpaces: !/\s/.test(body.password)
        };
        
        const allRulesMet = Object.values(passwordRules).every(rule => rule === true);
        if (!allRulesMet) {
            throw new Error('Password does not meet security requirements');
        }
        
        const newUser = {
            id: 'user_' + Date.now(),
            name: body.name,
            email: body.email,
            password: body.password
        };
        
        users.push(newUser);
        localStorage.setItem('budget_users', JSON.stringify(users));
        
        return {
            token: 'local_token_' + Date.now(),
            user: { id: newUser.id, name: newUser.name, email: newUser.email }
        };
    }

    // Transactions endpoints
    if (endpoint === '/transactions') {
        if (method === 'GET') {
            return JSON.parse(localStorage.getItem('budget_transactions') || '[]');
        }
        if (method === 'POST') {
            const transactions = JSON.parse(localStorage.getItem('budget_transactions') || '[]');
            const newTransaction = {
                _id: 'txn_' + Date.now(),
                ...body,
                userId: currentUser?.id,
                createdAt: new Date().toISOString()
            };
            transactions.push(newTransaction);
            localStorage.setItem('budget_transactions', JSON.stringify(transactions));
            return newTransaction;
        }
    }

    if (endpoint.startsWith('/transactions/')) {
        const id = endpoint.split('/')[2];
        const transactions = JSON.parse(localStorage.getItem('budget_transactions') || '[]');
        
        if (method === 'DELETE') {
            const filtered = transactions.filter(t => t._id !== id);
            localStorage.setItem('budget_transactions', JSON.stringify(filtered));
            return { message: 'Transaction deleted' };
        }
    }

    // Budgets endpoints
    if (endpoint === '/budgets') {
        if (method === 'GET') {
            return JSON.parse(localStorage.getItem('budget_budgets') || '[]');
        }
        if (method === 'POST') {
            const budgets = JSON.parse(localStorage.getItem('budget_budgets') || '[]');
            const newBudget = {
                _id: 'budget_' + Date.now(),
                ...body,
                userId: currentUser?.id,
                createdAt: new Date().toISOString()
            };
            budgets.push(newBudget);
            localStorage.setItem('budget_budgets', JSON.stringify(budgets));
            return newBudget;
        }
    }

    if (endpoint.startsWith('/budgets/')) {
        const id = endpoint.split('/')[2];
        const budgets = JSON.parse(localStorage.getItem('budget_budgets') || '[]');
        
        if (method === 'DELETE') {
            const filtered = budgets.filter(b => b._id !== id);
            localStorage.setItem('budget_budgets', JSON.stringify(filtered));
            return { message: 'Budget deleted' };
        }
    }

    // Savings endpoints
    if (endpoint === '/savings') {
        if (method === 'GET') {
            return JSON.parse(localStorage.getItem('budget_savings') || '[]');
        }
        if (method === 'POST') {
            const savings = JSON.parse(localStorage.getItem('budget_savings') || '[]');
            const newGoal = {
                _id: 'goal_' + Date.now(),
                ...body,
                userId: currentUser?.id,
                createdAt: new Date().toISOString()
            };
            savings.push(newGoal);
            localStorage.setItem('budget_savings', JSON.stringify(savings));
            return newGoal;
        }
    }

    if (endpoint.startsWith('/savings/')) {
        const id = endpoint.split('/')[2];
        
        if (endpoint.includes('/update')) {
            const savings = JSON.parse(localStorage.getItem('budget_savings') || '[]');
            const index = savings.findIndex(s => s._id === id);
            if (index !== -1) {
                savings[index] = { ...savings[index], ...body };
                localStorage.setItem('budget_savings', JSON.stringify(savings));
                return savings[index];
            }
        }
        
        if (method === 'DELETE') {
            const savings = JSON.parse(localStorage.getItem('budget_savings') || '[]');
            const filtered = savings.filter(s => s._id !== id);
            localStorage.setItem('budget_savings', JSON.stringify(filtered));
            return { message: 'Savings goal deleted' };
        }
    }

    return [];
}

// Initialize Application
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
    setupEventListeners();
    initializeDarkMode();
});

function initializeApp() {
    const savedUser = localStorage.getItem('budget_current_user');
    if (savedUser && authToken) {
        currentUser = JSON.parse(savedUser);
        showMainApp();
    } else {
        showLandingPage();
    }

    const today = new Date().toISOString().split('T')[0];
    const dateInputs = document.querySelectorAll('input[type="date"]');
    dateInputs.forEach(input => {
        if (!input.value) {
            input.value = today;
        }
    });
}

function setupEventListeners() {
    document.getElementById('show-signup')?.addEventListener('click', (e) => {
        e.preventDefault();
        switchAuthForm('signup');
    });

    document.getElementById('show-login')?.addEventListener('click', (e) => {
        e.preventDefault();
        switchAuthForm('login');
    });

    document.getElementById('loginForm')?.addEventListener('submit', handleLogin);
    document.getElementById('signupForm')?.addEventListener('submit', handleSignup);
    document.getElementById('logout-btn')?.addEventListener('click', handleLogout);

    // Password validation for signup
    document.getElementById('signupPassword')?.addEventListener('input', validatePasswordRealtime);
    
    // Password toggle functionality
    document.getElementById('loginPasswordToggle')?.addEventListener('click', () => togglePasswordVisibility('loginPassword', 'loginPasswordToggle'));
    document.getElementById('signupPasswordToggle')?.addEventListener('click', () => togglePasswordVisibility('signupPassword', 'signupPasswordToggle'));

    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.dataset.section;
            showSection(section);
        });
    });

    // Add click handler for "View all" link
    document.querySelectorAll('[data-section]').forEach(link => {
        if (link.classList.contains('view-all-link')) {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const section = link.dataset.section;
                showSection(section);
            });
        }
    });

    document.getElementById('income-form')?.addEventListener('submit', handleAddIncome);
    document.getElementById('expense-form')?.addEventListener('submit', handleAddExpense);
    document.getElementById('budget-form')?.addEventListener('submit', handleSetBudget);
    document.getElementById('savings-form')?.addEventListener('submit', handleCreateSavingsGoal);
    document.getElementById('filter-category')?.addEventListener('change', filterTransactions);
    document.getElementById('filter-type')?.addEventListener('change', filterTransactions);
    document.getElementById('dark-mode-toggle')?.addEventListener('click', toggleDarkMode);
}

function switchAuthForm(form) {
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');

    if (form === 'signup') {
        loginForm.classList.remove('active');
        signupForm.classList.add('active');
        // Reset password validation when switching to signup
        const signupPassword = document.getElementById('signupPassword');
        if (signupPassword) {
            signupPassword.value = '';
            validatePasswordRealtime({ target: signupPassword });
        }
    } else {
        signupForm.classList.remove('active');
        loginForm.classList.add('active');
    }
}

// ========================================
// Password Validation Functions
// ========================================

/**
 * Validates password against security rules
 * @param {string} password - The password to validate
 * @returns {object} - Validation result with rules status
 */
function validatePassword(password) {
    const rules = {
        minLength: password.length >= 8,
        hasUppercase: /[A-Z]/.test(password),
        hasLowercase: /[a-z]/.test(password),
        hasNumber: /[0-9]/.test(password),
        hasSpecialChar: /[@#$%&!]/.test(password),
        noSpaces: !/\s/.test(password)
    };

    const allRulesMet = Object.values(rules).every(rule => rule === true);

    return {
        isValid: allRulesMet,
        rules: rules
    };
}

/**
 * Real-time password validation as user types
 * Updates UI to show which rules are satisfied
 */
function validatePasswordRealtime(e) {
    const password = e.target.value;
    const validation = validatePassword(password);
    const signupButton = document.getElementById('signupButton');

    // Update each rule's visual state
    updateRuleStatus('rule-length', validation.rules.minLength);
    updateRuleStatus('rule-uppercase', validation.rules.hasUppercase);
    updateRuleStatus('rule-lowercase', validation.rules.hasLowercase);
    updateRuleStatus('rule-number', validation.rules.hasNumber);
    updateRuleStatus('rule-special', validation.rules.hasSpecialChar);
    updateRuleStatus('rule-spaces', validation.rules.noSpaces);

    // Enable/disable signup button based on validation
    if (signupButton) {
        signupButton.disabled = !validation.isValid;
    }
}

/**
 * Updates the visual status of a password rule
 * @param {string} ruleId - The ID of the rule element
 * @param {boolean} isValid - Whether the rule is satisfied
 */
function updateRuleStatus(ruleId, isValid) {
    const ruleElement = document.getElementById(ruleId);
    if (!ruleElement) return;

    if (isValid) {
        ruleElement.classList.remove('invalid');
        ruleElement.classList.add('valid');
    } else {
        ruleElement.classList.remove('valid');
        ruleElement.classList.add('invalid');
    }
}

/**
 * Toggles password visibility (show/hide)
 * @param {string} inputId - The ID of the password input
 * @param {string} toggleId - The ID of the toggle button
 */
function togglePasswordVisibility(inputId, toggleId) {
    const passwordInput = document.getElementById(inputId);
    const toggleButton = document.getElementById(toggleId);
    
    if (!passwordInput || !toggleButton) return;

    const icon = toggleButton.querySelector('i');
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        icon.classList.remove('fa-eye');
        icon.classList.add('fa-eye-slash');
        toggleButton.setAttribute('aria-label', 'Hide password');
    } else {
        passwordInput.type = 'password';
        icon.classList.remove('fa-eye-slash');
        icon.classList.add('fa-eye');
        toggleButton.setAttribute('aria-label', 'Show password');
    }
}

async function handleLogin(e) {
    e.preventDefault();

    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;

    try {
        const data = await apiCall('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });

        authToken = data.token;
        currentUser = data.user;
        
        localStorage.setItem('budget_token', authToken);
        localStorage.setItem('budget_current_user', JSON.stringify(currentUser));
        
        showMainApp();
        showToast('success', 'Success', `Welcome back, ${currentUser.name}!`);
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

async function handleSignup(e) {
    e.preventDefault();

    const name = document.getElementById('signupName').value;
    const email = document.getElementById('signupEmail').value;
    const password = document.getElementById('signupPassword').value;

    if (!name || !email || !password) {
        showToast('error', 'Error', 'Please fill in all fields');
        return;
    }

    // Client-side password validation
    const validation = validatePassword(password);
    if (!validation.isValid) {
        showToast('error', 'Weak Password', 'Please ensure your password meets all security requirements');
        return;
    }

    try {
        const data = await apiCall('/auth/register', {
            method: 'POST',
            body: JSON.stringify({ name, email, password })
        });

        authToken = data.token;
        currentUser = data.user;
        
        localStorage.setItem('budget_token', authToken);
        localStorage.setItem('budget_current_user', JSON.stringify(currentUser));
        
        showMainApp();
        showToast('success', 'Success', 'Account created successfully!');
    } catch (error) {
        // Handle specific password validation errors from backend
        if (error.message.includes('security requirements') || error.message.includes('Password does not meet')) {
            showToast('error', 'Weak Password', 'Your password does not meet the security requirements. Please ensure it contains at least 8 characters, uppercase and lowercase letters, numbers, and special characters.');
        } else {
            showToast('error', 'Error', error.message);
        }
    }
}

function handleLogout() {
    currentUser = null;
    authToken = null;
    localStorage.removeItem('budget_token');
    localStorage.removeItem('budget_current_user');
    showLandingPage();
    showToast('success', 'Success', 'Logged out successfully');
}

function showLandingPage() {
    document.getElementById('landing-page').style.display = 'flex';
    document.getElementById('main-app').style.display = 'none';
}

async function showMainApp() {
    document.getElementById('landing-page').style.display = 'none';
    document.getElementById('main-app').style.display = 'flex';

    if (currentUser) {
        document.getElementById('user-name').textContent = currentUser.name;
    }

    await loadAppData();
    updateDashboard();
    showSection('dashboard');
}

async function loadAppData() {
    try {
        const [transactionsData, budgetsData, savingsData] = await Promise.all([
            apiCall('/transactions'),
            apiCall('/budgets'),
            apiCall('/savings')
        ]);

        transactions = transactionsData.map(t => ({
            ...t,
            id: t._id,
            userId: t.userId,
            date: t.date?.split('T')[0] || new Date().toISOString().split('T')[0]
        }));

        budgets = budgetsData.map(b => ({
            ...b,
            id: b._id
        }));

        savingsGoals = savingsData.map(g => ({
            ...g,
            id: g._id
        }));
    } catch (error) {
        console.error('Error loading app data:', error);
        showToast('error', 'Error', 'Failed to load data');
    }
}

function showSection(sectionName) {
    document.querySelectorAll('.content-section').forEach(section => {
        section.classList.remove('active');
    });

    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });

    const targetSection = document.getElementById(`${sectionName}-section`);
    if (targetSection) {
        targetSection.classList.add('active');
    }

    const targetNav = document.querySelector(`[data-section="${sectionName}"]`);
    if (targetNav && targetNav.classList.contains('nav-item')) {
        targetNav.classList.add('active');
    }

    if (sectionName === 'transactions') {
        displayAllTransactions();
    } else if (sectionName === 'budget') {
        displayBudgetProgress();
    } else if (sectionName === 'savings') {
        displaySavingsGoals();
    }
}

// Continue with rest of the original app.js functions...
// (Income, Expense, Budget, Savings handlers, etc.)

async function handleAddIncome(e) {
    e.preventDefault();

    const description = document.getElementById('income-description').value;
    const amount = parseFloat(document.getElementById('income-amount').value);
    const category = document.getElementById('income-category').value;
    const date = document.getElementById('income-date').value;

    try {
        const newIncome = await apiCall('/transactions', {
            method: 'POST',
            body: JSON.stringify({
                userId: currentUser ? currentUser.id : "1",
                type: 'income',
                description,
                amount,
                category,
                date
            })
        });

        transactions.push({
            ...newIncome,
            id: newIncome._id
        });

        updateDashboard();
        showToast('success', 'Success', 'Income added successfully!');
        e.target.reset();
        document.getElementById('income-date').value = new Date().toISOString().split('T')[0];
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

async function handleAddExpense(e) {
    e.preventDefault();

    const description = document.getElementById('expense-description').value;
    const amount = parseFloat(document.getElementById('expense-amount').value);
    const category = document.getElementById('expense-category').value;
    const date = document.getElementById('expense-date').value;

    try {
        const newExpense = await apiCall('/transactions', {
            method: 'POST',
            body: JSON.stringify({
                userId: currentUser ? currentUser.id : "1",
                type: 'expense',
                description,
                amount,
                category,
                date
            })
        });

        transactions.push({
            ...newExpense,
            id: newExpense._id
        });

        updateDashboard();
        showToast('success', 'Success', 'Expense added successfully!');
        e.target.reset();
        document.getElementById('expense-date').value = new Date().toISOString().split('T')[0];
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

async function handleSetBudget(e) {
    e.preventDefault();

    const category = document.getElementById('budget-category').value;
    const limit = parseFloat(document.getElementById('budget-limit').value);

    try {
        const existingBudget = budgets.find(b => b.category === category);
        
        if (existingBudget) {
            showToast('warning', 'Warning', 'Budget for this category already exists');
            return;
        }

        const newBudget = await apiCall('/budgets', {
            method: 'POST',
            body: JSON.stringify({ category, limit })
        });

        budgets.push({
            ...newBudget,
            id: newBudget._id
        });

        displayBudgetProgress();
        showToast('success', 'Success', 'Budget set successfully!');
        e.target.reset();
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

async function handleCreateSavingsGoal(e) {
    e.preventDefault();

    const title = document.getElementById('savings-title').value;
    const targetAmount = parseFloat(document.getElementById('savings-target').value);
    const currentAmount = parseFloat(document.getElementById('savings-current').value);
    const deadline = document.getElementById('savings-deadline').value;

    try {
        const newGoal = await apiCall('/savings', {
            method: 'POST',
            body: JSON.stringify({
                title,
                targetAmount,
                currentAmount,
                deadline
            })
        });

        savingsGoals.push({
            ...newGoal,
            id: newGoal._id
        });

        displaySavingsGoals();
        updateDashboard();
        showToast('success', 'Success', 'Savings goal created!');
        e.target.reset();
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

async function updateDashboard() {
    try {
        const userId = currentUser ? currentUser.id : "1";
        const data = await apiCall(`/dashboard/${userId}`);

        document.getElementById('total-income').textContent = `₹${data.income.toFixed(2)}`;
        document.getElementById('total-expenses').textContent = `₹${data.expense.toFixed(2)}`;
        document.getElementById('current-balance').textContent = `₹${data.balance.toFixed(2)}`;
        document.getElementById('total-savings').textContent = `₹${data.savings.toFixed(2)}`;

        displayRecentTransactions();
        updateCharts();
    } catch (error) {
        console.error('Error fetching dashboard data:', error);
    }
}

function displayRecentTransactions() {
    const recentTransactionsList = document.getElementById('recent-transactions-list');
    if (!recentTransactionsList) return;

    const recentTransactions = transactions
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 5);

    if (recentTransactions.length === 0) {
        recentTransactionsList.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-receipt"></i>
                <h3>No transactions yet</h3>
                <p>Start by adding your first income or expense</p>
            </div>
        `;
        return;
    }

    recentTransactionsList.innerHTML = recentTransactions.map(transaction => `
        <div class="transaction-item">
            <div class="transaction-details">
                <div class="transaction-icon ${transaction.type}">
                    <i class="fas fa-arrow-${transaction.type === 'income' ? 'up' : 'down'}"></i>
                </div>
                <div class="transaction-info">
                    <h4>${transaction.description}</h4>
                    <div class="transaction-meta">
                        <span class="transaction-category">${transaction.category}</span>
                        <span>${new Date(transaction.date).toLocaleDateString()}</span>
                    </div>
                </div>
            </div>
            <div class="transaction-amount ${transaction.type}">
                ${transaction.type === 'income' ? '+' : '-'}₹${transaction.amount.toFixed(2)}
            </div>
        </div>
    `).join('');
}

function displayAllTransactions() {
    filterTransactions();
}

function filterTransactions() {
    const categoryFilter = document.getElementById('filter-category')?.value || '';
    const typeFilter = document.getElementById('filter-type')?.value || '';

    let filtered = transactions;

    if (categoryFilter) {
        filtered = filtered.filter(t => t.category === categoryFilter);
    }

    if (typeFilter) {
        filtered = filtered.filter(t => t.type === typeFilter);
    }

    const allTransactionsList = document.getElementById('all-transactions-list');
    if (!allTransactionsList) return;

    if (filtered.length === 0) {
        allTransactionsList.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-filter"></i>
                <h3>No transactions found</h3>
                <p>Try adjusting your filters</p>
            </div>
        `;
        return;
    }

    allTransactionsList.innerHTML = filtered
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .map(transaction => `
            <div class="transaction-item">
                <div class="transaction-details">
                    <div class="transaction-icon ${transaction.type}">
                        <i class="fas fa-arrow-${transaction.type === 'income' ? 'up' : 'down'}"></i>
                    </div>
                    <div class="transaction-info">
                        <h4>${transaction.description}</h4>
                        <div class="transaction-meta">
                            <span class="transaction-category">${transaction.category}</span>
                            <span>${new Date(transaction.date).toLocaleDateString()}</span>
                        </div>
                    </div>
                </div>
                <div class="transaction-amount ${transaction.type}">
                    ${transaction.type === 'income' ? '+' : '-'}₹${transaction.amount.toFixed(2)}
                </div>
                <div class="transaction-actions">
                    <button class="btn-delete" onclick="deleteTransaction('${transaction.id || transaction._id}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');
}

async function deleteTransaction(id) {
    if (!confirm('Are you sure you want to delete this transaction?')) {
        return;
    }

    try {
        await apiCall(`/transactions/${id}`, {
            method: 'DELETE'
        });

        transactions = transactions.filter(t => (t.id || t._id) !== id);
        updateDashboard();
        displayAllTransactions();
        showToast('success', 'Success', 'Transaction deleted');
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

function displayBudgetProgress() {
    const budgetProgressList = document.getElementById('budget-progress-list');
    if (!budgetProgressList) return;

    if (budgets.length === 0) {
        budgetProgressList.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-gauge-high"></i>
                <h3>No budgets set</h3>
                <p>Create your first budget to start tracking spending</p>
            </div>
        `;
        return;
    }

    budgetProgressList.innerHTML = budgets.map(budget => {
        const spent = transactions
            .filter(t => t.type === 'expense' && t.category === budget.category)
            .reduce((sum, t) => sum + t.amount, 0);

        const percentage = Math.min((spent / budget.limit) * 100, 100);
        const status = percentage > 90 ? 'danger' : percentage > 70 ? 'warning' : '';

        return `
            <div class="budget-item">
                <div class="budget-header">
                    <h4 class="budget-title">${budget.category}</h4>
                    <span class="budget-amount">₹${spent.toFixed(2)} / ₹${budget.limit.toFixed(2)}</span>
                </div>
                <div class="budget-progress-bar">
                    <div class="budget-progress-fill ${status}" style="width: ${percentage}%"></div>
                </div>
                <div class="budget-stats">${percentage.toFixed(1)}% used</div>
            </div>
        `;
    }).join('');
}

function displaySavingsGoals() {
    const savingsGoalsList = document.getElementById('savings-goals-list');
    if (!savingsGoalsList) return;

    if (savingsGoals.length === 0) {
        savingsGoalsList.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-bullseye"></i>
                <h3>No savings goals</h3>
                <p>Create your first savings goal to start tracking progress</p>
            </div>
        `;
        return;
    }

    savingsGoalsList.innerHTML = savingsGoals.map(goal => {
        const percentage = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
        const daysLeft = Math.ceil((new Date(goal.deadline) - new Date()) / (1000 * 60 * 60 * 24));

        return `
            <div class="savings-goal">
                <div class="goal-header">
                    <div class="goal-info">
                        <h4>${goal.title}</h4>
                        <p class="goal-deadline">${daysLeft > 0 ? `${daysLeft} days left` : 'Deadline passed'}</p>
                    </div>
                    <div class="goal-amount">
                        <div class="goal-current">₹${goal.currentAmount.toFixed(2)}</div>
                        <div class="goal-target">of ₹${goal.targetAmount.toFixed(2)}</div>
                    </div>
                </div>
                <div class="goal-progress">
                    <div class="goal-progress-bar">
                        <div class="goal-progress-fill" style="width: ${percentage}%"></div>
                    </div>
                    <div class="goal-percentage">${percentage.toFixed(1)}% completed</div>
                </div>
                <div class="goal-actions">
                    <button class="btn btn-small btn-secondary" onclick="updateSavingsGoal('${goal.id || goal._id}')">
                        <i class="fas fa-edit"></i> Update
                    </button>
                    <button class="btn btn-small btn-danger" onclick="deleteSavingsGoal('${goal.id || goal._id}')">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

async function updateSavingsGoal(id) {
    const goal = savingsGoals.find(g => (g.id || g._id) === id);
    if (!goal) return;

    const newAmount = prompt(`Update current amount for "${goal.title}":`, goal.currentAmount);
    if (newAmount === null) return;

    const amount = parseFloat(newAmount);
    if (isNaN(amount) || amount < 0) {
        showToast('error', 'Error', 'Invalid amount');
        return;
    }

    try {
        await apiCall(`/savings/${id}/update`, {
            method: 'PUT',
            body: JSON.stringify({ currentAmount: amount })
        });

        goal.currentAmount = amount;
        displaySavingsGoals();
        updateDashboard();
        showToast('success', 'Success', 'Savings goal updated!');
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

async function deleteSavingsGoal(id) {
    if (!confirm('Are you sure you want to delete this savings goal?')) {
        return;
    }

    try {
        await apiCall(`/savings/${id}`, {
            method: 'DELETE'
        });

        savingsGoals = savingsGoals.filter(g => (g.id || g._id) !== id);
        displaySavingsGoals();
        updateDashboard();
        showToast('success', 'Success', 'Savings goal deleted');
    } catch (error) {
        showToast('error', 'Error', error.message);
    }
}

function updateCharts() {
    updateExpenseChart();
    updateIncomeExpenseChart();
}

function updateExpenseChart() {
    const canvas = document.getElementById('expense-chart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    const expensesByCategory = transactions
        .filter(t => t.type === 'expense')
        .reduce((acc, t) => {
            acc[t.category] = (acc[t.category] || 0) + t.amount;
            return acc;
        }, {});

    const data = {
        labels: Object.keys(expensesByCategory),
        datasets: [{
            data: Object.values(expensesByCategory),
            backgroundColor: [
                '#FF6D5A',
                '#FFB020',
                '#00D97E',
                '#5A8DEE',
                '#FF8B7B',
                '#FFD464'
            ]
        }]
    };

    if (charts.expenseChart) {
        charts.expenseChart.destroy();
    }

    charts.expenseChart = new Chart(ctx, {
        type: 'doughnut',
        data: data,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
}

function updateIncomeExpenseChart() {
    const canvas = document.getElementById('income-expense-chart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    const last6Months = [];
    const now = new Date();
    
    for (let i = 5; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        last6Months.push(date.toLocaleDateString('en-US', { month: 'short' }));
    }

    const incomeData = last6Months.map((month, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
        return transactions
            .filter(t => t.type === 'income' && new Date(t.date).getMonth() === date.getMonth())
            .reduce((sum, t) => sum + t.amount, 0);
    });

    const expenseData = last6Months.map((month, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
        return transactions
            .filter(t => t.type === 'expense' && new Date(t.date).getMonth() === date.getMonth())
            .reduce((sum, t) => sum + t.amount, 0);
    });

    const data = {
        labels: last6Months,
        datasets: [
            {
                label: 'Income',
                data: incomeData,
                backgroundColor: '#00D97E',
                borderColor: '#00D97E',
                tension: 0.4
            },
            {
                label: 'Expenses',
                data: expenseData,
                backgroundColor: '#FF6D5A',
                borderColor: '#FF6D5A',
                tension: 0.4
            }
        ]
    };

    if (charts.incomeExpenseChart) {
        charts.incomeExpenseChart.destroy();
    }

    charts.incomeExpenseChart = new Chart(ctx, {
        type: 'line',
        data: data,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom'
                }
            },
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

function initializeDarkMode() {
    const savedMode = localStorage.getItem('budget_dark_mode');
    if (savedMode === 'true') {
        document.body.classList.add('dark-mode');
        updateDarkModeIcon();
    }
}

function toggleDarkMode() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    localStorage.setItem('budget_dark_mode', isDark);
    updateDarkModeIcon();
}

function updateDarkModeIcon() {
    const icon = document.querySelector('#dark-mode-toggle i');
    if (icon) {
        if (document.body.classList.contains('dark-mode')) {
            icon.className = 'fas fa-sun';
        } else {
            icon.className = 'fas fa-moon';
        }
    }
}

function showToast(type, title, message) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const iconMap = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };

    toast.innerHTML = `
        <div class="toast-icon">
            <i class="fas ${iconMap[type]}"></i>
        </div>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            <div class="toast-message">${message}</div>
        </div>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'slideOutRight 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ==================== PROFILE SECTION FUNCTIONALITY ====================

// Profile Data Management
let userProfile = {
    name: '',
    email: '',
    avatar: '',
    monthlyBudget: 0,
    joinedDate: new Date().toISOString()
};

// Load user profile
function loadUserProfile() {
    const savedProfile = localStorage.getItem('budget_user_profile');
    if (savedProfile) {
        userProfile = JSON.parse(savedProfile);
    } else if (currentUser) {
        userProfile = {
            name: currentUser.name || 'User',
            email: currentUser.email || '',
            avatar: '',
            monthlyBudget: parseFloat(localStorage.getItem('budget_monthly_target')) || 0,
            joinedDate: new Date().toISOString()
        };
        saveUserProfile();
    }
    
    // Set default avatar if none exists
    if (!userProfile.avatar) {
        userProfile.avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(userProfile.name)}&background=FF6D5A&color=fff&size=200`;
    }
    
    updateProfileDisplay();
}

// Save user profile
function saveUserProfile() {
    localStorage.setItem('budget_user_profile', JSON.stringify(userProfile));
}

// Update profile display in header
function updateProfileHeaderDisplay() {
    const userNameElement = document.getElementById('user-name');
    const userAvatarSmall = document.getElementById('user-avatar-small');
    
    if (userNameElement && userProfile.name) {
        userNameElement.textContent = userProfile.name;
    }
    
    if (userAvatarSmall && userProfile.avatar) {
        userAvatarSmall.src = userProfile.avatar;
        userAvatarSmall.onerror = function() {
            this.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(userProfile.name)}&background=FF6D5A&color=fff&size=200`;
        };
    }
}

// Update profile section display
function updateProfileDisplay() {
    // Update header
    updateProfileHeaderDisplay();
    
    // Update profile section
    const profileName = document.getElementById('profile-name-display');
    const profileEmail = document.getElementById('profile-email-display');
    const profileJoined = document.getElementById('profile-joined-display');
    const profileAvatar = document.getElementById('profile-avatar');
    
    if (profileName) profileName.textContent = userProfile.name;
    if (profileEmail) profileEmail.textContent = userProfile.email;
    
    if (profileJoined && userProfile.joinedDate) {
        const joinDate = new Date(userProfile.joinedDate);
        profileJoined.textContent = joinDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }
    
    if (profileAvatar) {
        profileAvatar.src = userProfile.avatar;
        profileAvatar.onerror = function() {
            this.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(userProfile.name)}&background=FF6D5A&color=fff&size=200`;
        };
    }
    
    // Update financial summary in profile
    updateProfileFinancialSummary();
}

// Update profile financial summary
function updateProfileFinancialSummary() {
    const totalIncome = transactions
        .filter(t => t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0);

    const totalExpenses = transactions
        .filter(t => t.type === 'expense')
        .reduce((sum, t) => sum + t.amount, 0);

    const remainingBalance = totalIncome - totalExpenses;

    // Update profile financial values
    const profileIncome = document.getElementById('profile-total-income');
    const profileExpenses = document.getElementById('profile-total-expenses');
    const profileBalance = document.getElementById('profile-remaining-balance');
    const profileBudget = document.getElementById('profile-monthly-budget');
    
    if (profileIncome) profileIncome.textContent = `₹${totalIncome.toFixed(2)}`;
    if (profileExpenses) profileExpenses.textContent = `₹${totalExpenses.toFixed(2)}`;
    if (profileBalance) profileBalance.textContent = `₹${remainingBalance.toFixed(2)}`;
    if (profileBudget) profileBudget.textContent = `₹${userProfile.monthlyBudget.toFixed(2)}`;
    
    // Update budget utilization
    updateBudgetUtilization(totalExpenses);
}

// Update budget utilization progress
function updateBudgetUtilization(totalExpenses) {
    const utilizationBar = document.getElementById('budget-utilization-bar');
    const utilizationPercentage = document.getElementById('budget-utilization-percentage');
    const utilizationHint = document.getElementById('budget-utilization-hint');
    
    if (!utilizationBar || !userProfile.monthlyBudget) return;
    
    const percentage = Math.min((totalExpenses / userProfile.monthlyBudget) * 100, 100);
    
    utilizationBar.style.width = `${percentage}%`;
    
    // Update color based on usage
    utilizationBar.classList.remove('warning', 'danger');
    if (percentage > 90) {
        utilizationBar.classList.add('danger');
    } else if (percentage > 70) {
        utilizationBar.classList.add('warning');
    }
    
    if (utilizationPercentage) {
        utilizationPercentage.textContent = `${percentage.toFixed(1)}%`;
    }
    
    if (utilizationHint) {
        if (percentage >= 100) {
            utilizationHint.textContent = '⚠️ You have exceeded your monthly budget!';
            utilizationHint.style.color = 'var(--color-danger)';
        } else if (percentage > 90) {
            utilizationHint.textContent = '⚠️ You are close to your budget limit!';
            utilizationHint.style.color = 'var(--color-warning)';
        } else {
            utilizationHint.textContent = `You've used ${percentage.toFixed(1)}% of your monthly budget`;
            utilizationHint.style.color = 'var(--color-text-muted)';
        }
    }
}

// Edit profile toggle
function toggleProfileEdit() {
    const detailsView = document.getElementById('profile-details-view');
    const editForm = document.getElementById('profile-edit-form');
    const avatarUploadBtn = document.getElementById('avatar-upload-btn');
    const editBtn = document.getElementById('edit-profile-btn');
    
    if (!detailsView || !editForm) return;
    
    if (editForm.style.display === 'none' || !editForm.style.display) {
        // Show edit form
        detailsView.style.display = 'none';
        editForm.style.display = 'flex';
        avatarUploadBtn.style.display = 'flex';
        
        // Populate form with current values
        document.getElementById('edit-profile-name').value = userProfile.name;
        document.getElementById('edit-monthly-budget').value = userProfile.monthlyBudget;
        
        editBtn.innerHTML = '<i class="fas fa-times"></i> Cancel';
    } else {
        // Hide edit form
        detailsView.style.display = 'flex';
        editForm.style.display = 'none';
        avatarUploadBtn.style.display = 'none';
        
        editBtn.innerHTML = '<i class="fas fa-edit"></i> Edit Profile';
    }
}

// Save profile changes
function saveProfileChanges() {
    const newName = document.getElementById('edit-profile-name').value.trim();
    const newBudget = parseFloat(document.getElementById('edit-monthly-budget').value) || 0;
    
    if (!newName) {
        showToast('error', 'Error', 'Name cannot be empty');
        return;
    }
    
    // Update profile
    userProfile.name = newName;
    userProfile.monthlyBudget = newBudget;
    
    // Update current user as well
    if (currentUser) {
        currentUser.name = newName;
        localStorage.setItem('budget_current_user', JSON.stringify(currentUser));
    }
    
    // Save monthly budget separately
    localStorage.setItem('budget_monthly_target', newBudget.toString());
    
    // Update avatar if none exists
    if (!userProfile.avatar || userProfile.avatar.includes('ui-avatars.com')) {
        userProfile.avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(newName)}&background=FF6D5A&color=fff&size=200`;
    }
    
    saveUserProfile();
    updateProfileDisplay();
    toggleProfileEdit();
    
    showToast('success', 'Success', 'Profile updated successfully!');
}

// Handle avatar upload
function handleAvatarUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    // Check file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
        showToast('error', 'Error', 'Image size must be less than 2MB');
        return;
    }
    
    // Check file type
    if (!file.type.startsWith('image/')) {
        showToast('error', 'Error', 'Please select a valid image file');
        return;
    }
    
    // Read and convert to base64
    const reader = new FileReader();
    reader.onload = function(e) {
        userProfile.avatar = e.target.result;
        saveUserProfile();
        updateProfileDisplay();
        showToast('success', 'Success', 'Profile photo updated!');
    };
    reader.readAsDataURL(file);
}

// Export user data
function exportUserData() {
    const exportData = {
        profile: userProfile,
        transactions: transactions,
        budgets: budgets,
        savingsGoals: savingsGoals,
        exportDate: new Date().toISOString()
    };
    
    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const downloadLink = document.createElement('a');
    downloadLink.href = URL.createObjectURL(dataBlob);
    downloadLink.download = `budget-export-${new Date().toISOString().split('T')[0]}.json`;
    downloadLink.click();
    
    showToast('success', 'Success', 'Data exported successfully!');
}

// Change password (placeholder for future implementation)
function changePassword() {
    showToast('info', 'Coming Soon', 'Password change functionality will be available in the next update');
}

// Setup profile event listeners
function setupProfileEventListeners() {
    // Edit profile button
    const editProfileBtn = document.getElementById('edit-profile-btn');
    if (editProfileBtn) {
        editProfileBtn.addEventListener('click', toggleProfileEdit);
    }
    
    // Save profile button
    const saveProfileBtn = document.getElementById('save-profile-btn');
    if (saveProfileBtn) {
        saveProfileBtn.addEventListener('click', saveProfileChanges);
    }
    
    // Cancel edit button
    const cancelEditBtn = document.getElementById('cancel-edit-btn');
    if (cancelEditBtn) {
        cancelEditBtn.addEventListener('click', toggleProfileEdit);
    }
    
    // Avatar upload button
    const avatarUploadBtn = document.getElementById('avatar-upload-btn');
    const avatarInput = document.getElementById('avatar-input');
    if (avatarUploadBtn && avatarInput) {
        avatarUploadBtn.addEventListener('click', () => avatarInput.click());
        avatarInput.addEventListener('change', handleAvatarUpload);
    }
    
    // Quick action buttons
    document.querySelectorAll('.quick-action-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const section = btn.dataset.section;
            if (section) {
                showSection(section);
            }
        });
    });
    
    // Export data button
    const exportBtn = document.getElementById('export-data-btn');
    if (exportBtn) {
        exportBtn.addEventListener('click', exportUserData);
    }
    
    // Change password button
    const changePasswordBtn = document.getElementById('change-password-btn');
    if (changePasswordBtn) {
        changePasswordBtn.addEventListener('click', changePassword);
    }
    
    // Sidebar logout button
    const logoutSidebarBtn = document.getElementById('logout-btn-sidebar');
    if (logoutSidebarBtn) {
        logoutSidebarBtn.addEventListener('click', handleLogout);
    }
    
    // Profile header click
    const profileHeader = document.getElementById('user-profile-header');
    if (profileHeader) {
        profileHeader.addEventListener('click', () => {
            showSection('profile');
        });
    }
}

// Override the original showMainApp to include profile initialization
const originalShowMainApp = showMainApp;
showMainApp = async function() {
    await originalShowMainApp.call(this);
    loadUserProfile();
    setupProfileEventListeners();
    updateProfileFinancialSummary();
};

// Override updateDashboard to also update profile
const originalUpdateDashboard = updateDashboard;
updateDashboard = function() {
    originalUpdateDashboard.call(this);
    if (document.getElementById('profile-section')) {
        updateProfileFinancialSummary();
    }
};

// Initialize profile on page load
document.addEventListener('DOMContentLoaded', function() {
    setupProfileEventListeners();
});


// ==================== AI FORECASTING SYSTEM ====================

// Forecasting state
let forecastData = {
    predictions: [],
    accuracy: 0,
    insights: [],
    alerts: [],
    history: []
};

/**
 * Simple Moving Average for time series forecasting
 */
function calculateMovingAverage(data, window = 3) {
    if (data.length < window) return data[data.length - 1] || 0;
    
    const slice = data.slice(-window);
    return slice.reduce((sum, val) => sum + val, 0) / window;
}

/**
 * Linear Regression for trend prediction
 */
function linearRegression(data) {
    const n = data.length;
    if (n === 0) return { slope: 0, intercept: 0 };
    
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    
    for (let i = 0; i < n; i++) {
        sumX += i;
        sumY += data[i];
        sumXY += i * data[i];
        sumXX += i * i;
    }
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    
    return { slope, intercept };
}

/**
 * Predict next value using linear regression
 */
function predictNextValue(data) {
    if (data.length === 0) return 0;
    if (data.length === 1) return data[0];
    
    const { slope, intercept } = linearRegression(data);
    const nextIndex = data.length;
    return slope * nextIndex + intercept;
}

/**
 * Calculate forecast accuracy based on historical data
 */
function calculateAccuracy(actual, predicted) {
    if (actual === 0) return 100;
    
    const error = Math.abs(actual - predicted);
    const accuracy = Math.max(0, 100 - (error / actual) * 100);
    return Math.min(100, accuracy);
}

/**
 * Get monthly expenses for the last N months
 */
function getMonthlyExpenses(months = 6) {
    const monthlyData = {};
    
    transactions.filter(t => t.type === 'expense').forEach(transaction => {
        const date = new Date(transaction.date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        
        if (!monthlyData[monthKey]) {
            monthlyData[monthKey] = 0;
        }
        monthlyData[monthKey] += transaction.amount;
    });
    
    const sortedMonths = Object.keys(monthlyData).sort();
    const recentMonths = sortedMonths.slice(-months);
    
    return recentMonths.map(month => monthlyData[month]);
}

/**
 * Get category-wise expenses
 */
function getCategoryExpenses() {
    const categoryData = {};
    
    transactions.filter(t => t.type === 'expense').forEach(transaction => {
        if (!categoryData[transaction.category]) {
            categoryData[transaction.category] = 0;
        }
        categoryData[transaction.category] += transaction.amount;
    });
    
    return categoryData;
}

/**
 * Predict category-wise expenses for next month
 */
function predictCategoryExpenses() {
    const predictions = {};
    const monthlyByCategory = {};
    
    // Group by category and month
    transactions.filter(t => t.type === 'expense').forEach(transaction => {
        const date = new Date(transaction.date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        
        if (!monthlyByCategory[transaction.category]) {
            monthlyByCategory[transaction.category] = {};
        }
        if (!monthlyByCategory[transaction.category][monthKey]) {
            monthlyByCategory[transaction.category][monthKey] = 0;
        }
        monthlyByCategory[transaction.category][monthKey] += transaction.amount;
    });
    
    // Predict for each category
    Object.keys(monthlyByCategory).forEach(category => {
        const monthlyValues = Object.keys(monthlyByCategory[category])
            .sort()
            .map(month => monthlyByCategory[category][month]);
        
        predictions[category] = predictNextValue(monthlyValues);
    });
    
    return predictions;
}

/**
 * Generate AI insights based on spending patterns
 */
function generateAIInsights(currentMonth, predictedMonth, categoryPredictions) {
    const insights = [];
    
    // Trend analysis
    const trend = ((predictedMonth - currentMonth) / currentMonth) * 100;
    
    if (trend > 10) {
        insights.push({
            type: 'warning',
            icon: 'fa-arrow-trend-up',
            title: 'Increasing Spending Trend',
            message: `Your expenses are predicted to increase by ${trend.toFixed(1)}% next month. Consider reviewing your budget.`
        });
    } else if (trend < -10) {
        insights.push({
            type: 'success',
            icon: 'fa-arrow-trend-down',
            title: 'Decreasing Spending Trend',
            message: `Great news! Your expenses are predicted to decrease by ${Math.abs(trend).toFixed(1)}% next month.`
        });
    } else {
        insights.push({
            type: 'info',
            icon: 'fa-minus',
            title: 'Stable Spending Pattern',
            message: `Your spending is expected to remain relatively stable next month (±${Math.abs(trend).toFixed(1)}%).`
        });
    }
    
    // Category analysis
    const sortedCategories = Object.entries(categoryPredictions)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);
    
    if (sortedCategories.length > 0) {
        const topCategory = sortedCategories[0];
        insights.push({
            type: 'info',
            icon: 'fa-chart-pie',
            title: 'Top Spending Category',
            message: `${topCategory[0]} is predicted to be your highest expense category next month at ₹${topCategory[1].toFixed(2)}.`
        });
    }
    
    // Budget comparison
    if (userProfile.monthlyBudget > 0) {
        const budgetUtilization = (predictedMonth / userProfile.monthlyBudget) * 100;
        
        if (budgetUtilization > 90) {
            insights.push({
                type: 'danger',
                icon: 'fa-exclamation-triangle',
                title: 'Budget Alert',
                message: `Warning! Predicted expenses (₹${predictedMonth.toFixed(2)}) may exceed ${budgetUtilization.toFixed(1)}% of your monthly budget.`
            });
        } else if (budgetUtilization > 75) {
            insights.push({
                type: 'warning',
                icon: 'fa-info-circle',
                title: 'Budget Watch',
                message: `You're predicted to use ${budgetUtilization.toFixed(1)}% of your monthly budget. Monitor your spending closely.`
            });
        } else {
            insights.push({
                type: 'success',
                icon: 'fa-check-circle',
                title: 'Within Budget',
                message: `Good job! Predicted expenses are ${budgetUtilization.toFixed(1)}% of your budget, well within limits.`
            });
        }
    }
    
    // Savings recommendation
    const avgIncome = transactions
        .filter(t => t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0) / Math.max(1, transactions.filter(t => t.type === 'income').length);
    
    if (avgIncome > 0) {
        const savingsPotential = avgIncome - predictedMonth;
        if (savingsPotential > 0) {
            insights.push({
                type: 'success',
                icon: 'fa-piggy-bank',
                title: 'Savings Opportunity',
                message: `Based on your average income, you could save approximately ₹${savingsPotential.toFixed(2)} next month!`
            });
        }
    }
    
    return insights;
}

/**
 * Generate overspending alerts
 */
function generateSpendingAlerts(categoryPredictions) {
    const alerts = [];
    
    // Check against category budgets
    budgets.forEach(budget => {
        const predicted = categoryPredictions[budget.category] || 0;
        const utilizationRate = (predicted / budget.limit) * 100;
        
        if (utilizationRate > 100) {
            alerts.push({
                type: 'danger',
                icon: 'fa-exclamation-circle',
                title: `${budget.category} - Over Budget`,
                message: `Predicted to exceed budget by ₹${(predicted - budget.limit).toFixed(2)} (${utilizationRate.toFixed(1)}% of limit)`
            });
        } else if (utilizationRate > 80) {
            alerts.push({
                type: 'warning',
                icon: 'fa-exclamation-triangle',
                title: `${budget.category} - Near Limit`,
                message: `Predicted to use ${utilizationRate.toFixed(1)}% of budget (₹${predicted.toFixed(2)} of ₹${budget.limit.toFixed(2)})`
            });
        }
    });
    
    return alerts;
}

/**
 * Main forecast generation function
 */
async function generateForecast() {
    // Show loading state
    const btn = document.getElementById('generateForecastBtn');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating...';
    btn.disabled = true;
    
    try {
        // Wait a bit for effect
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Get monthly expense data
        const monthlyExpenses = getMonthlyExpenses(6);
        
        if (monthlyExpenses.length === 0) {
            showToast('warning', 'Insufficient Data', 'Add more expense transactions to generate accurate forecasts');
            return;
        }
        
        // Predict next month's total expenses
        const nextMonthPrediction = predictNextValue(monthlyExpenses);
        const currentMonthAvg = monthlyExpenses.length > 0 
            ? monthlyExpenses[monthlyExpenses.length - 1] 
            : 0;
        
        // Calculate accuracy based on recent predictions
        const accuracy = monthlyExpenses.length >= 2 
            ? calculateAccuracy(monthlyExpenses[monthlyExpenses.length - 1], 
                              predictNextValue(monthlyExpenses.slice(0, -1)))
            : 85;
        
        // Predict category-wise expenses
        const categoryPredictions = predictCategoryExpenses();
        
        // Generate insights
        const insights = generateAIInsights(currentMonthAvg, nextMonthPrediction, categoryPredictions);
        
        // Generate alerts
        const alerts = generateSpendingAlerts(categoryPredictions);
        
        // Update forecast data
        forecastData = {
            predictions: monthlyExpenses.concat([nextMonthPrediction]),
            nextMonthPrediction,
            currentMonthAvg,
            accuracy,
            categoryPredictions,
            insights,
            alerts,
            timestamp: new Date().toISOString()
        };
        
        // Add to history
        addToForecastHistory(forecastData);
        
        // Update UI
        updateForecastUI();
        
        showToast('success', 'Forecast Generated', 'AI predictions updated successfully');
    } catch (error) {
        console.error('Forecast generation error:', error);
        showToast('error', 'Error', 'Failed to generate forecast');
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

/**
 * Update forecast UI with generated data
 */
function updateForecastUI() {
    // Update next month prediction card
    const nextMonthDate = new Date();
    nextMonthDate.setMonth(nextMonthDate.getMonth() + 1);
    document.getElementById('nextMonthDate').textContent = nextMonthDate.toLocaleDateString('en-US', { 
        month: 'long', 
        year: 'numeric' 
    });
    
    document.getElementById('nextMonthForecast').textContent = `₹${forecastData.nextMonthPrediction.toFixed(2)}`;
    
    const trend = ((forecastData.nextMonthPrediction - forecastData.currentMonthAvg) / forecastData.currentMonthAvg) * 100;
    const trendElement = document.getElementById('nextMonthTrend');
    trendElement.className = 'forecast-trend ' + (trend > 0 ? 'danger' : trend < 0 ? 'success' : 'neutral');
    trendElement.innerHTML = `
        <i class="fas fa-arrow-${trend > 0 ? 'up' : trend < 0 ? 'down' : 'minus'}"></i>
        <span>${Math.abs(trend).toFixed(1)}%</span> from current month
    `;
    
    // Update current month average
    document.getElementById('currentMonthAverage').textContent = `₹${forecastData.currentMonthAvg.toFixed(2)}`;
    
    // Update accuracy
    document.getElementById('modelAccuracy').textContent = `${forecastData.accuracy.toFixed(0)}%`;
    const accuracyLabel = forecastData.accuracy >= 85 ? 'Excellent' : 
                          forecastData.accuracy >= 70 ? 'Good' : 
                          forecastData.accuracy >= 50 ? 'Fair' : 'Low';
    document.getElementById('accuracyLabel').textContent = accuracyLabel;
    
    // Update insights
    updateInsightsList();
    
    // Update alerts
    updateAlertsList();
    
    // Update charts
    updateForecastCharts();
}

/**
 * Update AI insights list
 */
function updateInsightsList() {
    const container = document.getElementById('aiInsightsList');
    
    if (forecastData.insights.length === 0) {
        container.innerHTML = `
            <div class="insight-item info">
                <i class="fas fa-info-circle"></i>
                <div>
                    <h4>No insights available</h4>
                    <p>Generate a forecast to see AI-powered insights</p>
                </div>
            </div>
        `;
        return;
    }
    
    container.innerHTML = forecastData.insights.map(insight => `
        <div class="insight-item ${insight.type}">
            <i class="fas ${insight.icon}"></i>
            <div>
                <h4>${insight.title}</h4>
                <p>${insight.message}</p>
            </div>
        </div>
    `).join('');
}

/**
 * Update spending alerts list
 */
function updateAlertsList() {
    const container = document.getElementById('spendingAlertsList');
    
    if (forecastData.alerts.length === 0) {
        container.innerHTML = `
            <div class="alert-item neutral">
                <i class="fas fa-shield-check"></i>
                <div>
                    <h4>All Good!</h4>
                    <p>No overspending alerts. Your predicted expenses are within budget limits.</p>
                </div>
            </div>
        `;
        return;
    }
    
    container.innerHTML = forecastData.alerts.map(alert => `
        <div class="alert-item ${alert.type}">
            <i class="fas ${alert.icon}"></i>
            <div>
                <h4>${alert.title}</h4>
                <p>${alert.message}</p>
            </div>
        </div>
    `).join('');
}

/**
 * Update forecast charts
 */
function updateForecastCharts() {
    updateForecastTrendChart();
    updateCategoryForecastChart();
}

/**
 * Update forecast trend chart
 */
function updateForecastTrendChart() {
    const canvas = document.getElementById('forecastTrendChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    const monthlyExpenses = getMonthlyExpenses(6);
    const labels = [];
    const now = new Date();
    
    for (let i = monthlyExpenses.length - 1; i >= 0; i--) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        labels.push(date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }));
    }
    
    labels.push(new Date(now.getFullYear(), now.getMonth() + 1, 1)
        .toLocaleDateString('en-US', { month: 'short', year: 'numeric' }));
    
    const actualData = monthlyExpenses.concat([null]);
    const predictedData = new Array(monthlyExpenses.length).fill(null).concat([forecastData.nextMonthPrediction]);
    
    if (charts.forecastTrendChart) {
        charts.forecastTrendChart.destroy();
    }
    
    charts.forecastTrendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Actual Expenses',
                    data: actualData,
                    borderColor: '#FF6D5A',
                    backgroundColor: 'rgba(255, 109, 90, 0.1)',
                    borderWidth: 3,
                    tension: 0.4,
                    fill: true
                },
                {
                    label: 'Predicted Expenses',
                    data: predictedData,
                    borderColor: '#8B5CF6',
                    backgroundColor: 'rgba(139, 92, 246, 0.1)',
                    borderWidth: 3,
                    borderDash: [10, 5],
                    tension: 0.4,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.dataset.label + ': ₹' + (context.parsed.y || 0).toFixed(2);
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return '₹' + value;
                        }
                    }
                }
            }
        }
    });
}

/**
 * Update category forecast chart
 */
function updateCategoryForecastChart() {
    const canvas = document.getElementById('categoryForecastChart');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    
    const categories = Object.keys(forecastData.categoryPredictions || {});
    const values = Object.values(forecastData.categoryPredictions || {});
    
    if (charts.categoryForecastChart) {
        charts.categoryForecastChart.destroy();
    }
    
    charts.categoryForecastChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: categories,
            datasets: [{
                data: values,
                backgroundColor: [
                    '#FF6D5A',
                    '#FFB020',
                    '#00D97E',
                    '#5A8DEE',
                    '#8B5CF6',
                    '#FF8B7B'
                ]
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return context.label + ': ₹' + context.parsed.toFixed(2);
                        }
                    }
                }
            }
        }
    });
}

/**
 * Add forecast to history
 */
function addToForecastHistory(forecast) {
    const history = JSON.parse(localStorage.getItem('budget_forecast_history') || '[]');
    
    history.unshift({
        timestamp: forecast.timestamp,
        prediction: forecast.nextMonthPrediction,
        accuracy: forecast.accuracy,
        month: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    });
    
    // Keep only last 10
    if (history.length > 10) {
        history.pop();
    }
    
    localStorage.setItem('budget_forecast_history', JSON.stringify(history));
    updateForecastHistory();
}

/**
 * Update forecast history display
 */
function updateForecastHistory() {
    const container = document.getElementById('forecastHistoryList');
    const history = JSON.parse(localStorage.getItem('budget_forecast_history') || '[]');
    
    if (history.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-clock"></i>
                <h3>No forecast history</h3>
                <p>Your prediction history will appear here</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = history.map(item => `
        <div class="history-item">
            <div class="history-item-info">
                <h4>Forecast for ${item.month}</h4>
                <p>Generated on ${new Date(item.timestamp).toLocaleDateString()}</p>
            </div>
            <div class="history-item-value">
                <div class="forecast-amount">₹${item.prediction.toFixed(2)}</div>
                <div class="forecast-accuracy">
                    <i class="fas fa-check-circle"></i>
                    ${item.accuracy.toFixed(0)}% accuracy
                </div>
            </div>
        </div>
    `).join('');
}

/**
 * Clear forecast history
 */
function clearForecastHistory() {
    if (confirm('Are you sure you want to clear all forecast history?')) {
        localStorage.removeItem('budget_forecast_history');
        updateForecastHistory();
        showToast('success', 'History Cleared', 'Forecast history has been cleared');
    }
}

/**
 * Initialize AI Forecaster
 */
function initializeAIForecaster() {
    const generateBtn = document.getElementById('generateForecastBtn');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    
    if (generateBtn) {
        generateBtn.addEventListener('click', generateForecast);
    }
    
    if (clearHistoryBtn) {
        clearHistoryBtn.addEventListener('click', clearForecastHistory);
    }
    
    // Load history on page load
    updateForecastHistory();
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', function() {
    initializeAIForecaster();
});

