// public/js/manager.js

document.addEventListener('DOMContentLoaded', () => {
    console.log("Manager Portal JS Loaded Successfully.");


    const deleteEmpForms = document.querySelectorAll('form[action*="/manager/employee/delete"]');
    deleteEmpForms.forEach(form => {
        form.addEventListener('submit', (e) => {
            const confirmed = confirm("Are you sure you want to delete this employee? This action cannot be undone.");
            if (!confirmed) {
                e.preventDefault(); // Stop the form from submitting if cancelled
            }
        });
    });


});