/*
 * Static replacement for the old WordPress Contact Form 7 forms.
 * There is no server, so a submission opens the visitor's email app
 * with the message already filled in, addressed to Offbeat CCU.
 * To receive submissions without an email app (Formspree, Web3Forms,
 * a Google Apps Script, ...), set FORM_ENDPOINT to that URL.
 */
(function () {
  var TO = 'digital@offbeatccu.com';
  var FORM_ENDPOINT = '';

  function field(form, sel) {
    var el = form.querySelector(sel);
    return el ? el.value.trim() : '';
  }

  function status(form, msg, ok) {
    var out = form.querySelector('.wpcf7-response-output');
    if (!out) return;
    out.textContent = msg;
    out.removeAttribute('aria-hidden');
    out.style.display = 'block';
    out.style.borderColor = ok ? '#46b450' : '#dc3232';
  }

  document.querySelectorAll('form[data-static-form]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = field(form, 'input[type="text"]');
      var email = field(form, 'input[type="email"]');
      var message = field(form, 'textarea');
      if (!name || !email || !message) {
        status(form, 'Please fill in your name, email and message.', false);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        status(form, 'Please enter a valid email address.', false);
        return;
      }
      var data = { name: name, email: email, message: message, page: location.pathname };

      if (FORM_ENDPOINT) {
        fetch(FORM_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(data)
        }).then(function (r) {
          if (!r.ok) throw new Error(r.status);
          form.reset();
          status(form, 'Thank you for your message. It has been sent.', true);
        }).catch(function () {
          status(form, 'Something went wrong. Please email us at ' + TO + '.', false);
        });
        return;
      }

      var body = message + '\n\n— ' + name + ' (' + email + ')';
      location.href = 'mailto:' + TO +
        '?subject=' + encodeURIComponent('Website enquiry from ' + name) +
        '&body=' + encodeURIComponent(body);
      status(form, 'Opening your email app to send the message…', true);
    });
  });
})();
