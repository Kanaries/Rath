import { IAnalyticType, IRow, ISemanticType } from "visual-insights";
import { IMuteFieldBase, IRawField } from "../../interfaces";
import { inferGeoRole, inferSemanticType, normalizeColumn, profileColumn } from "../../lib/meta/infer";
import { inferAnalyticTypeFromSemanticType } from "../../utils";

const isEmpty = (value: any) => value === null || value === undefined || value === '';

function inferDisable (column: readonly any[], semanticType: ISemanticType) {
    // 1. sparse column
    // 2. constant column
    // 3. unique column, unless it holds fractions, which are measured and not assigned
    const values = column.filter(value => !isEmpty(value));
    if ((column.length - values.length) / column.length > 0.25) {
        return true;
    }
    const valueSet: Set<any> = new Set(values);
    if (valueSet.size === 1) return true;
    if (valueSet.size > 50 && valueSet.size === column.length) {
        for (let v of valueSet) {
            // Numbers in text files are strings.
            const value = typeof v === 'string' && semanticType === 'quantitative' && !isNaN(Number(v)) ? Number(v) : v;
            if (typeof value !== 'string' && !Number.isInteger(value)) {
                return false;
            }
        }
        return true;
    }

    return false;
}

export interface IInferMetaResult {
    fields: IRawField[];
    /** The columns whose values have to be replaced for the inferred type to be readable, by field id. */
    columns: { [fid: string]: any[] };
}

/** Infers what is left as `?`. Types that are already set, by the user or by the source, are kept. */
export function inferMeta (props: { dataSource: IRow[]; fields: IMuteFieldBase[] }): IInferMetaResult {
    const { dataSource, fields } = props;
    const names = fields.map(field => field.name || '');
    const result: IInferMetaResult = { fields: [], columns: {} };
    for (let field of fields) {
        const name = field.name || '';
        const column = dataSource.map(row => row[field.fid]);
        const profile = profileColumn(column);
        const semanticType: ISemanticType = field.semanticType === '?' ? inferSemanticType(profile, name) : field.semanticType;
        let geoRole = field.geoRole;
        if (geoRole === '?' || geoRole === undefined) {
            geoRole = semanticType === 'quantitative' ? inferGeoRole(profile, name, names) : 'none';
        }
        let analyticType: IAnalyticType;
        if (field.analyticType !== '?') {
            analyticType = field.analyticType;
        } else {
            analyticType = geoRole === 'none' ? inferAnalyticTypeFromSemanticType(semanticType) : 'dimension';
        }
        const normalized = normalizeColumn(column, semanticType, name);
        const disable: boolean = field.disable === '?' ? inferDisable(normalized ?? column, semanticType) : Boolean(field.disable);
        if (normalized) result.columns[field.fid] = normalized;
        result.fields.push({
            fid: field.fid,
            name: field.name ? field.name : field.fid,
            analyticType,
            semanticType,
            disable,
            geoRole
        })
    }
    return result
}
