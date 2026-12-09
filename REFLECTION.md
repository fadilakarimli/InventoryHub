# Copilot reflection worksheet

Complete this file after reviewing the project and using Microsoft Copilot. Use your own observations for each bracket. The project files alone establish implementation details, not which suggestions Copilot made.

| Activity | Prompt to try in Microsoft Copilot | What to verify |
| --- | --- | --- |
| Integration | Trace one product creation from the browser form to SQLite and back. What could break this exchange? | Add a product. Check the POST body and 201 response in the browser Network panel. |
| Debugging | Why might parsing JSON after a successful DELETE fail? Review the fetch helper. | Delete the product. Check the 204 response and whether the row disappears. |
| JSON | Review the types and response shapes used by the product form and API. | Add a duplicate SKU. Compare the 409 error body with the successful creation response. |
| Performance | Review the search handler and pagination query. What work do they avoid, and what still scales with catalog size? | Type several letters quickly. Inspect the number of requests and the page size in the JSON metadata. |

## Short submission draft

I asked Microsoft Copilot to review [specific integration code], and I verified its advice by [action and observed result]. When investigating [integration issue], Copilot suggested [actual suggestion], which I checked by [test]. For the JSON contract, I [change or verification] after discussing [specific field or response] with Copilot. I also reviewed [performance technique] with Copilot and observed [specific result]. The most useful lesson for me was [your takeaway].

